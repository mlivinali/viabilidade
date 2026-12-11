/**
 * Servidor do sistema de viabilidade: API de estudos (Postgres, JSONB, versões) e arquivos do app web.
 *
 * Variáveis de ambiente:
 *   DATABASE_URL    conexão Postgres (obrigatória)
 *   APP_SENHA       senha de acesso (obrigatória; uso interno, um só acesso)
 *   SESSAO_SEGREDO  segredo para assinar o cookie de sessão (obrigatório, 32+ caracteres)
 *   PORTA           padrão 3000
 *   HOST            padrão 127.0.0.1 (atrás de um proxy HTTPS)
 */
import cookie from '@fastify/cookie';
import estatico from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrar } from '../src/motor/migrar';

function exigir(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável de ambiente ${nome} não definida.`);
  return v;
}

const DATABASE_URL = exigir('DATABASE_URL');
const APP_SENHA = exigir('APP_SENHA');
const SESSAO_SEGREDO = exigir('SESSAO_SEGREDO');
if (SESSAO_SEGREDO.length < 32) throw new Error('SESSAO_SEGREDO deve ter pelo menos 32 caracteres.');
const PORTA = Number(process.env.PORTA ?? 3000);
const HOST = process.env.HOST ?? '127.0.0.1';
const PRODUCAO = process.env.NODE_ENV === 'production';

const pool = new pg.Pool({ connectionString: DATABASE_URL });

const ESQUEMA = `
create table if not exists estudos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  versao integer not null,
  dados jsonb not null,
  arquivado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create table if not exists estudo_versoes (
  estudo_id uuid not null references estudos(id),
  versao integer not null,
  nome text not null,
  dados jsonb not null,
  criado_em timestamptz not null default now(),
  primary key (estudo_id, versao)
);
alter table estudo_versoes add column if not exists rotulo text;`;

const hash = (s: string) => createHash('sha256').update(s).digest();
const senhaConfere = (s: string) => timingSafeEqual(hash(s), hash(APP_SENHA));

const app = Fastify({ logger: { level: PRODUCAO ? 'info' : 'warn' }, bodyLimit: 5 * 1024 * 1024 });
await app.register(cookie, { secret: SESSAO_SEGREDO });

const COOKIE = 'viab_sessao';
const DURACAO_S = 60 * 60 * 24 * 14;

function autenticado(req: FastifyRequest): boolean {
  const c = req.cookies[COOKIE];
  if (!c) return false;
  const u = req.unsignCookie(c);
  if (!u.valid || !u.value) return false;
  const expira = Number(u.value);
  return Number.isFinite(expira) && expira > Date.now();
}

app.addHook('onRequest', async (req, res) => {
  if (!req.url.startsWith('/api/') || req.url === '/api/entrar') return;
  if (!autenticado(req)) return res.code(401).send({ erro: 'Não autenticado.' });
});

app.post<{ Body: { senha?: string } }>('/api/entrar', async (req, res) => {
  if (!senhaConfere(String(req.body?.senha ?? ''))) {
    await new Promise((r) => setTimeout(r, 800));
    return res.code(401).send({ erro: 'Senha incorreta.' });
  }
  res.setCookie(COOKIE, String(Date.now() + DURACAO_S * 1000), {
    signed: true,
    httpOnly: true,
    sameSite: 'strict',
    secure: PRODUCAO,
    path: '/',
    maxAge: DURACAO_S,
  });
  return res.code(204).send();
});

app.post('/api/sair', async (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  return res.code(204).send();
});

const linha = (r: Record<string, unknown>) => ({
  id: r.id,
  nome: r.nome,
  versao: r.versao,
  atualizadoEm: r.atualizado_em,
  ...(r.dados ? { dados: r.dados } : {}),
});

function validar(dados: unknown, res: FastifyReply) {
  try {
    const e = migrar(dados);
    if (!e.nome?.trim()) throw new Error('O estudo precisa de um nome.');
    return e;
  } catch (e) {
    res.code(400).send({ erro: `Estudo inválido: ${e instanceof Error ? e.message : String(e)}` });
    return null;
  }
}

app.get('/api/estudos', async () => {
  const r = await pool.query('select id, nome, versao, atualizado_em from estudos where not arquivado order by atualizado_em desc');
  return r.rows.map(linha);
});

app.get<{ Params: { id: string } }>('/api/estudos/:id', async (req, res) => {
  const r = await pool.query('select id, nome, versao, atualizado_em, dados from estudos where id = $1', [req.params.id]).catch(() => null);
  if (!r?.rows[0]) return res.code(404).send({ erro: 'Estudo não encontrado.' });
  return linha(r.rows[0]);
});

app.post<{ Body: { dados: unknown } }>('/api/estudos', async (req, res) => {
  const e = validar(req.body?.dados, res);
  if (!e) return;
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await c.query('insert into estudos (nome, versao, dados) values ($1, 1, $2) returning id, nome, versao, atualizado_em, dados', [e.nome, e]);
    await c.query('insert into estudo_versoes (estudo_id, versao, nome, dados) values ($1, 1, $2, $3)', [r.rows[0].id, e.nome, e]);
    await c.query('commit');
    return linha(r.rows[0]);
  } catch (x) {
    await c.query('rollback');
    throw x;
  } finally {
    c.release();
  }
});

app.put<{ Params: { id: string }; Body: { dados: unknown; versao: number; marco?: string } }>('/api/estudos/:id', async (req, res) => {
  const e = validar(req.body?.dados, res);
  if (!e) return;
  const c = await pool.connect();
  try {
    await c.query('begin');
    const atual = await c.query('select versao from estudos where id = $1 for update', [req.params.id]);
    if (!atual.rows[0]) {
      await c.query('rollback');
      return res.code(404).send({ erro: 'Estudo não encontrado.' });
    }
    if (atual.rows[0].versao !== req.body.versao) {
      await c.query('rollback');
      return res.code(409).send({ erro: `O estudo foi salvo em outro lugar (no servidor está a versão ${atual.rows[0].versao}).` });
    }
    const v = atual.rows[0].versao + 1;
    const r = await c.query(
      'update estudos set nome = $2, versao = $3, dados = $4, atualizado_em = now() where id = $1 returning id, nome, versao, atualizado_em, dados',
      [req.params.id, e.nome, v, e],
    );
    // Salvamento automático: o histórico guarda um retrato no máximo a cada 15 minutos,
    // ou sempre que o usuário marca uma versão com nome.
    const marco = typeof req.body.marco === 'string' && req.body.marco.trim() ? req.body.marco.trim().slice(0, 120) : null;
    const ultimo = await c.query('select max(criado_em) as t from estudo_versoes where estudo_id = $1', [req.params.id]);
    const antigo = !ultimo.rows[0]?.t || Date.now() - new Date(ultimo.rows[0].t).getTime() > 15 * 60 * 1000;
    if (marco || antigo)
      await c.query('insert into estudo_versoes (estudo_id, versao, nome, dados, rotulo) values ($1, $2, $3, $4, $5)', [req.params.id, v, e.nome, e, marco]);
    await c.query('commit');
    return linha(r.rows[0]);
  } catch (x) {
    await c.query('rollback');
    throw x;
  } finally {
    c.release();
  }
});

app.delete<{ Params: { id: string } }>('/api/estudos/:id', async (req, res) => {
  await pool.query('update estudos set arquivado = true, atualizado_em = now() where id = $1', [req.params.id]);
  return res.code(204).send();
});

app.get<{ Params: { id: string } }>('/api/estudos/:id/versoes', async (req) => {
  const r = await pool.query('select versao, nome, rotulo, criado_em from estudo_versoes where estudo_id = $1 order by versao desc', [req.params.id]);
  return r.rows.map((x) => ({ versao: x.versao, nome: x.nome, rotulo: x.rotulo ?? undefined, criadoEm: x.criado_em }));
});

app.get<{ Params: { id: string; v: string } }>('/api/estudos/:id/versoes/:v', async (req, res) => {
  const r = await pool.query('select dados from estudo_versoes where estudo_id = $1 and versao = $2', [req.params.id, Number(req.params.v)]);
  if (!r.rows[0]) return res.code(404).send({ erro: 'Versão não encontrada.' });
  return { dados: r.rows[0].dados };
});

// App web (build do Vite). Em desenvolvimento, use o servidor do Vite, que encaminha /api para cá.
const pastaWeb = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'web');
if (existsSync(pastaWeb)) {
  await app.register(estatico, { root: pastaWeb });
  app.setNotFoundHandler((req, res) => (req.url.startsWith('/api/') ? res.code(404).send({ erro: 'Rota não encontrada.' }) : res.sendFile('index.html')));
}

await pool.query(ESQUEMA);
await app.listen({ port: PORTA, host: HOST });
console.log(`Viabilidade em http://${HOST}:${PORTA}`);
