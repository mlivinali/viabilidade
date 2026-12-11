import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { calcular, type Resultado } from '../src/motor/calcular';
import { migrar } from '../src/motor/migrar';
import type { Estudo } from '../src/motor/tipos';
import { importarEveV3 } from '../src/importar/eveV3';
import { api, NaoAutenticado, type ItemLista, type Versao } from './api';
import { Capital } from './entrada/Capital';
import { Despesas } from './entrada/Despesas';
import { Obra } from './entrada/Obra';
import { Produto } from './entrada/Produto';
import { Terrenos } from './entrada/Terrenos';
import modelo from './modelo-estudo.json';
import { FluxoMensal, Sensibilidade } from './resultado/Resultados';
import { Botao } from './ui';
import { ETAPAS, ROTULO_SITUACAO, situacaoDaEtapa, type IdEtapa } from './v2/etapas';
import { AvisoTelaAntiga, CabecalhoEtapa, NavEtapas, Regua } from './v2/moldura';
import { ResultadoEtapa } from './v2/ResultadoEtapa';
import { VendasEtapa } from './v2/VendasEtapa';
import { VisaoGeral } from './v2/VisaoGeral';
import { DatasEtapa } from './v2/DatasEtapa';
import demoIcone from './v2/demo-icone.json';
import './v2/estilo-v2.css';

/** Protótipo publicado sem servidor: abre o ÍCONE e desliga salvar. */
const DEMO = import.meta.env.VITE_DEMO === '1';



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
  const [autenticado, setAutenticado] = useState<boolean | null>(DEMO ? true : null);
  const [lista, setLista] = useState<ItemLista[]>([]);
  const [aberto, setAberto] = useState<Aberto | null>(DEMO ? { id: null, versao: 0, estudo: migrar(structuredClone(demoIcone)) } : null);
  const [sujo, setSujo] = useState(false);
  const [aba, setAba] = useState<IdEtapa | 'json'>('visao');
  const ir = (id: IdEtapa | 'json') => {
    setAba(id);
    window.scrollTo({ top: 0 });
  };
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
  useEffect(() => {
    if (!DEMO) recarregarLista();
  }, [recarregarLista]);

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
    if (DEMO) {
      setMsg({ tipo: 'ok', texto: 'Protótipo: salvar está desligado. As alterações valem só nesta tela.' });
      return;
    }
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
    setAba('datas');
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
        setAba('visao');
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
  const e = aberto?.estudo;
  const etapa = ETAPAS.find((x) => x.id === aba);
  const antiga = (conteudo: ReactNode) => (
    <>
      {etapa && <CabecalhoEtapa etapa={etapa} />}
      <AvisoTelaAntiga />
      {conteudo}
    </>
  );
  return (
    <div className="app-v2">
      <header className="barra">
        <div className="marca-v2">Viabilidade</div>
        {aberto && e ? (
          <div className="barra-estudo">
            <b>{e.nome}</b>
            <span>
              {[e.local, e.responsavel].filter(Boolean).join(' · ')}
              {(e.local || e.responsavel) && ' · '}
              {DEMO ? 'protótipo · dados do ÍCONE' : aberto.id ? `versão ${aberto.versao}` : 'não salvo'}
              {!DEMO && sujo && ' · alterações não salvas'}
            </span>
          </div>
        ) : (
          <div className="barra-estudo" />
        )}
        <div className="barra-acoes">
          {aberto && (
            <>
              <button className="barra-botao primario" onClick={salvar} disabled={!DEMO && !sujo} title="Ctrl+S">
                Salvar
              </button>
              <button className="barra-botao" onClick={duplicar}>
                Duplicar
              </button>
              <button className="barra-botao" onClick={exportar}>
                Exportar
              </button>
              {aberto.id && (
                <button className="barra-botao" onClick={() => api.versoes(aberto.id!).then(setVersoes).catch(tratar)}>
                  Versões
                </button>
              )}
            </>
          )}
          {!DEMO && (
            <button className="barra-botao" onClick={() => api.sair().then(() => setAutenticado(false)).catch(tratar)}>
              Sair
            </button>
          )}
        </div>
      </header>

      <aside className="trilha">
        {!DEMO && (
          <div className="trilha-estudos">
            <select value={aberto?.id ?? ''} onChange={(ev) => ev.target.value && abrir(ev.target.value)}>
              <option value="">{aberto ? (aberto.id ? 'Trocar de estudo…' : 'Estudo não salvo') : 'Abrir estudo…'}</option>
              {lista.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome} (v{x.versao})
                </option>
              ))}
            </select>
            <div>
              <Botao tipo="leve" onClick={novo}>
                + novo
              </Botao>
              <Botao tipo="leve" onClick={importar}>
                importar
              </Botao>
            </div>
          </div>
        )}
        {aberto &&
          ETAPAS.map((et, k) => {
            const s = situacaoDaEtapa(r, et.id);
            const novaFase = k === 0 || ETAPAS[k - 1].fase !== et.fase;
            return (
              <div key={et.id}>
                {novaFase && k > 0 && <div className="trilha-fase">{et.fase}</div>}
                <button className={`trilha-item ${aba === et.id ? 'ativo' : ''}`} onClick={() => ir(et.id)}>
                  {s ? <span className={`ponto ${s}`} title={ROTULO_SITUACAO[s]} /> : <span className="ponto visao" />}
                  <span className="trilha-txt">
                    {et.titulo}
                    {r && et.produz && <small>{et.produz(r)}</small>}
                  </span>
                  {et.nova && DEMO && <span className="tag-nova">nova</span>}
                </button>
              </div>
            );
          })}
        {aberto && (
          <button className={`trilha-item json ${aba === 'json' ? 'ativo' : ''}`} onClick={() => ir('json')}>
            <span className="trilha-txt">Estudo em JSON (avançado)</span>
          </button>
        )}
      </aside>

      <main className="palco">
        {msg && (
          <div className={`aviso ${msg.tipo}`} onClick={() => setMsg(null)}>
            {msg.texto} <span className="cinza">(fechar)</span>
          </div>
        )}
        {versoes && aberto && (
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
        {!aberto || !e ? (
          <div className="vazio">
            <p>Abra um estudo, crie um novo a partir do modelo da planilha ou importe um arquivo.</p>
          </div>
        ) : (
          <div className="folha">
            {calculo.erro && <div className="aviso erro">O estudo não pôde ser calculado: {calculo.erro}</div>}
            {aba === 'visao' && r && <VisaoGeral r={r} e={e} ir={ir} />}
            {aba === 'datas' && <DatasEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'mix' && antiga(<Produto e={e} set={set} r={r} />)}
            {aba === 'terreno' && antiga(<Terrenos e={e} set={set} r={r} />)}
            {aba === 'obra' && antiga(<Obra e={e} set={set} r={r} />)}
            {aba === 'vendas' && <VendasEtapa e={e} set={set} r={r} />}
            {aba === 'despesas' && antiga(<Despesas e={e} set={set} r={r} />)}
            {aba === 'capital' && antiga(<Capital e={e} set={set} r={r} />)}
            {aba === 'fluxo' && r && antiga(<FluxoMensal r={r} e={e} />)}
            {aba === 'resultado' && r && <ResultadoEtapa r={r} e={e} />}
            {aba === 'indicadores' && antiga(<Sensibilidade e={e} />)}
            {aba === 'json' && (
              <EditorJson
                e={e}
                onAplicar={(n) =>
                  set((d) => {
                    for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k];
                    Object.assign(d, n);
                  })
                }
              />
            )}
            {aba !== 'json' && <NavEtapas atual={aba} ir={ir} />}
          </div>
        )}
      </main>
      {aberto && e && <Regua r={r} e={e} abrirRessalvas={() => ir('visao')} />}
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
