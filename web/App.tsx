import { useCallback, useEffect, useMemo, useState } from 'react';
import { calcular, type Resultado } from '../src/motor/calcular';
import { migrar } from '../src/motor/migrar';
import type { Estudo } from '../src/motor/tipos';
import { importarEveV3 } from '../src/importar/eveV3';
import { api, NaoAutenticado, type ItemLista, type Versao } from './api';
import { Capital } from './entrada/Capital';
import { Despesas } from './entrada/Despesas';
import { Geral } from './entrada/Geral';
import { Obra } from './entrada/Obra';
import { Produto } from './entrada/Produto';
import { Terrenos } from './entrada/Terrenos';
import { Vendas } from './entrada/Vendas';
import { moeda } from './formato';
import modelo from './modelo-estudo.json';
import { Dre, FluxoMensal, Resumo, Sensibilidade } from './resultado/Resultados';
import { Botao } from './ui';

const ABAS = [
  ['resumo', 'Resumo', 'resultado'],
  ['fluxo', 'Fluxo mensal', 'resultado'],
  ['dre', 'DRE', 'resultado'],
  ['sens', 'Sensibilidade', 'resultado'],
  ['geral', 'Geral', 'entrada'],
  ['terrenos', 'Terrenos', 'entrada'],
  ['produto', 'Produto', 'entrada'],
  ['obra', 'Obra', 'entrada'],
  ['vendas', 'Vendas', 'entrada'],
  ['despesas', 'Despesas e impostos', 'entrada'],
  ['capital', 'Financiamento e investidores', 'entrada'],
  ['json', 'JSON', 'entrada'],
] as const;
type Aba = (typeof ABAS)[number][0];

interface Aberto {
  id: string | null;
  versao: number;
  estudo: Estudo;
}

function Entrar({ onOk }: { onOk: () => void }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  return (
    <div className="entrar">
      <form
        onSubmit={async (ev) => {
          ev.preventDefault();
          try {
            await api.entrar(senha);
            onOk();
          } catch (e) {
            setErro(e instanceof Error ? e.message : String(e));
          }
        }}
      >
        <h1>Viabilidade</h1>
        <input type="password" placeholder="Senha" value={senha} autoFocus onChange={(e) => setSenha(e.target.value)} />
        <button className="botao primario" type="submit">
          Entrar
        </button>
        {erro && <p className="alerta">{erro}</p>}
      </form>
    </div>
  );
}

/** Reconhece o formato do arquivo: estudo nosso (qualquer versão) ou estado do sistema EVE v3. */
function lerArquivo(texto: string, nomeArquivo: string): Estudo {
  const doc = JSON.parse(texto);
  if (doc && typeof doc === 'object' && 'versaoEsquema' in doc) return migrar(doc);
  if (doc && typeof doc === 'object' && 'vmi' in doc && 'lancamento_mes' in doc) return importarEveV3(doc, nomeArquivo.replace(/(\.eve)?\.json$/i, ''));
  throw new Error('Arquivo não reconhecido: esperado um estudo deste sistema ou o estado de um estudo do EVE v3.');
}

export function App() {
  const [autenticado, setAutenticado] = useState<boolean | null>(null);
  const [lista, setLista] = useState<ItemLista[]>([]);
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [sujo, setSujo] = useState(false);
  const [aba, setAba] = useState<Aba>('resumo');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [versoes, setVersoes] = useState<Versao[] | null>(null);

  const tratar = useCallback((e: unknown) => {
    if (e instanceof NaoAutenticado) setAutenticado(false);
    else setMsg({ tipo: 'erro', texto: e instanceof Error ? e.message : String(e) });
  }, []);

  const recarregarLista = useCallback(() => {
    api
      .listar()
      .then((l) => {
        setLista(l);
        setAutenticado(true);
      })
      .catch(tratar);
  }, [tratar]);
  useEffect(recarregarLista, [recarregarLista]);

  useEffect(() => {
    const aviso = (ev: BeforeUnloadEvent) => {
      if (sujo) ev.preventDefault();
    };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [sujo]);

  const calculo = useMemo((): { r: Resultado | null; erro: string | null } => {
    if (!aberto) return { r: null, erro: null };
    try {
      return { r: calcular(aberto.estudo), erro: null };
    } catch (e) {
      return { r: null, erro: e instanceof Error ? e.message : String(e) };
    }
  }, [aberto]);

  const set = useCallback((f: (d: Estudo) => void) => {
    setAberto((a) => {
      if (!a) return a;
      const d = structuredClone(a.estudo);
      f(d);
      return { ...a, estudo: d };
    });
    setSujo(true);
  }, []);

  const podeTrocar = () => !sujo || confirm('Há alterações não salvas. Descartar?');

  const abrir = async (id: string) => {
    if (!podeTrocar()) return;
    try {
      const s = await api.abrir(id);
      setAberto({ id: s.id, versao: s.versao, estudo: migrar(s.dados) });
      setSujo(false);
      setVersoes(null);
    } catch (e) {
      tratar(e);
    }
  };

  const salvar = useCallback(async () => {
    if (!aberto) return;
    try {
      const s = aberto.id ? await api.salvar(aberto.id, aberto.versao, aberto.estudo) : await api.criar(aberto.estudo);
      setAberto((a) => (a ? { ...a, id: s.id, versao: s.versao } : a));
      setSujo(false);
      setVersoes(null);
      setMsg({ tipo: 'ok', texto: `Salvo (versão ${s.versao}).` });
      recarregarLista();
    } catch (e) {
      tratar(e);
    }
  }, [aberto, recarregarLista, tratar]);

  useEffect(() => {
    const atalho = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 's') {
        ev.preventDefault();
        void salvar();
      }
    };
    window.addEventListener('keydown', atalho);
    return () => window.removeEventListener('keydown', atalho);
  }, [salvar]);

  const novo = () => {
    if (!podeTrocar()) return;
    const e = migrar(structuredClone(modelo));
    e.nome = 'Novo estudo';
    setAberto({ id: null, versao: 0, estudo: e });
    setSujo(true);
    setAba('geral');
  };

  const importar = () => {
    if (!podeTrocar()) return;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const e = lerArquivo(await f.text(), f.name);
        setAberto({ id: null, versao: 0, estudo: e });
        setSujo(true);
        setAba('resumo');
        setMsg({ tipo: 'ok', texto: 'Importado. Confira e salve.' });
      } catch (e) {
        tratar(e);
      }
    };
    inp.click();
  };

  const exportar = () => {
    if (!aberto) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(aberto.estudo, null, 2)], { type: 'application/json' }));
    a.download = `${aberto.estudo.nome}.json`;
    a.click();
  };

  const duplicar = () => {
    if (!aberto) return;
    setAberto({ id: null, versao: 0, estudo: { ...structuredClone(aberto.estudo), nome: `${aberto.estudo.nome} (cópia)` } });
    setSujo(true);
  };

  if (autenticado === false) return <Entrar onOk={recarregarLista} />;

  const r = calculo.r;
  return (
    <div className="app">
      <aside>
        <div className="marca">Viabilidade</div>
        <div className="acoes-lista">
          <Botao tipo="primario" onClick={novo}>
            + Novo
          </Botao>
          <Botao onClick={importar} title="Arquivo JSON deste sistema ou do EVE v3">
            Importar
          </Botao>
        </div>
        <nav className="estudos">
          {lista.map((x) => (
            <button key={x.id} className={aberto?.id === x.id ? 'ativo' : ''} onClick={() => abrir(x.id)}>
              <span>{x.nome}</span>
              <small>
                v{x.versao} · {new Date(x.atualizadoEm).toLocaleDateString('pt-BR')}
              </small>
            </button>
          ))}
          {!lista.length && <p className="nota">Nenhum estudo salvo.</p>}
        </nav>
        <button
          className="sair"
          onClick={() =>
            api
              .sair()
              .then(() => setAutenticado(false))
              .catch(tratar)
          }
        >
          Sair
        </button>
      </aside>

      <main>
        {msg && (
          <div className={`aviso ${msg.tipo}`} onClick={() => setMsg(null)}>
            {msg.texto} <span className="cinza">(fechar)</span>
          </div>
        )}
        {!aberto ? (
          <div className="vazio">
            <p>Abra um estudo na lista, crie um novo (a partir do modelo da planilha) ou importe um arquivo.</p>
          </div>
        ) : (
          <>
            <header className="topo">
              <div>
                <h1>{aberto.estudo.nome}</h1>
                <span className="cinza">
                  {aberto.id ? `versão ${aberto.versao}` : 'não salvo'}
                  {sujo && ' · alterações não salvas'}
                  {r && <> · VGV {moeda(r.mix.vgvBruto)} · lucro {moeda(r.dre.lucroLiquido)}</>}
                  {r && <span className={r.conclusao.viavel ? 'ok' : 'alerta'}> · {r.conclusao.viavel ? 'viável' : 'não viável'}</span>}
                </span>
              </div>
              <div className="acoes">
                <Botao tipo="primario" onClick={salvar} disabled={!sujo} title="Ctrl+S">
                  Salvar
                </Botao>
                <Botao onClick={duplicar}>Duplicar</Botao>
                <Botao onClick={exportar}>Exportar JSON</Botao>
                {aberto.id && (
                  <Botao
                    onClick={() =>
                      api
                        .versoes(aberto.id!)
                        .then(setVersoes)
                        .catch(tratar)
                    }
                  >
                    Versões
                  </Botao>
                )}
                {aberto.id && (
                  <Botao
                    tipo="perigo"
                    onClick={() => {
                      if (confirm(`Arquivar "${aberto.estudo.nome}"? Ele sai da lista, mas continua no banco.`))
                        api
                          .arquivar(aberto.id!)
                          .then(() => {
                            setAberto(null);
                            setSujo(false);
                            recarregarLista();
                          })
                          .catch(tratar);
                    }}
                  >
                    Arquivar
                  </Botao>
                )}
              </div>
            </header>
            {versoes && (
              <div className="versoes">
                <b>Versões salvas</b> (abrir uma versão antiga carrega o conteúdo dela; salvar cria uma nova versão)
                <ul>
                  {versoes.map((v) => (
                    <li key={v.versao}>
                      <button
                        className="link"
                        onClick={() =>
                          api
                            .versao(aberto.id!, v.versao)
                            .then((x) => {
                              if (!podeTrocar()) return;
                              setAberto({ ...aberto, estudo: migrar(x.dados) });
                              setSujo(v.versao !== aberto.versao);
                              setVersoes(null);
                            })
                            .catch(tratar)
                        }
                      >
                        v{v.versao}
                      </button>{' '}
                      {new Date(v.criadoEm).toLocaleString('pt-BR')} · {v.nome}
                    </li>
                  ))}
                </ul>
                <Botao tipo="leve" onClick={() => setVersoes(null)}>
                  fechar
                </Botao>
              </div>
            )}
            <nav className="abas">
              {ABAS.map(([k, n, g], i) => (
                <button key={k} className={`${aba === k ? 'ativo' : ''} ${g} ${i > 0 && ABAS[i - 1][2] !== g ? 'separa' : ''}`} onClick={() => setAba(k)}>
                  {n}
                </button>
              ))}
            </nav>
            {calculo.erro && <div className="aviso erro">O estudo não pôde ser calculado: {calculo.erro}</div>}
            <div className="conteudo">
              {aba === 'resumo' && r && <Resumo r={r} e={aberto.estudo} />}
              {aba === 'fluxo' && r && <FluxoMensal r={r} e={aberto.estudo} />}
              {aba === 'dre' && r && <Dre r={r} />}
              {aba === 'sens' && <Sensibilidade e={aberto.estudo} />}
              {aba === 'geral' && <Geral e={aberto.estudo} set={set} r={r} />}
              {aba === 'terrenos' && <Terrenos e={aberto.estudo} set={set} r={r} />}
              {aba === 'produto' && <Produto e={aberto.estudo} set={set} r={r} />}
              {aba === 'obra' && <Obra e={aberto.estudo} set={set} r={r} />}
              {aba === 'vendas' && <Vendas e={aberto.estudo} set={set} r={r} />}
              {aba === 'despesas' && <Despesas e={aberto.estudo} set={set} r={r} />}
              {aba === 'capital' && <Capital e={aberto.estudo} set={set} r={r} />}
              {aba === 'json' && <EditorJson e={aberto.estudo} onAplicar={(n) =>
                    set((d) => {
                      for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k];
                      Object.assign(d, n);
                    })
                  } />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function EditorJson({ e, onAplicar }: { e: Estudo; onAplicar: (e: Estudo) => void }) {
  const [texto, setTexto] = useState(() => JSON.stringify(e, null, 2));
  const [erro, setErro] = useState('');
  useEffect(() => setTexto(JSON.stringify(e, null, 2)), [e]);
  return (
    <section className="secao">
      <header>
        <h3>Estudo em JSON</h3>
        <Botao
          tipo="primario"
          onClick={() => {
            try {
              const n = migrar(JSON.parse(texto));
              calcular(n);
              onAplicar(n);
              setErro('');
            } catch (x) {
              setErro(x instanceof Error ? x.message : String(x));
            }
          }}
        >
          Aplicar
        </Botao>
      </header>
      <p className="nota">Para campos avançados que ainda não têm tela. O conteúdo é validado pelo motor antes de ser aplicado.</p>
      {erro && <p className="alerta">{erro}</p>}
      <textarea className="json" value={texto} spellCheck={false} onChange={(ev) => setTexto(ev.target.value)} />
    </section>
  );
}
