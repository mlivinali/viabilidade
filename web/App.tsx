import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { calcular, type Resultado } from '../src/motor/calcular';
import { migrar } from '../src/motor/migrar';
import type { Estudo } from '../src/motor/tipos';
import { importarEveV3 } from '../src/importar/eveV3';
import { api, ErroHttp, NaoAutenticado, type ItemLista, type Versao } from './api';
import modelo from './modelo-estudo.json';
import { IndicadoresEtapa } from './v2/IndicadoresEtapa';
import { ComparacaoVersoes } from './v2/ComparacaoVersoes';
import { compararEstudos, type LinhaComparacao } from '../src/motor/comparar';
import { Botao } from './ui';
import { ETAPAS, ROTULO_SITUACAO, situacaoDaEtapa, type IdEtapa } from './v2/etapas';
import { NavEtapas, Regua } from './v2/moldura';
import { ResultadoEtapa } from './v2/ResultadoEtapa';
import { VendasEtapa } from './v2/VendasEtapa';
import { VisaoGeral } from './v2/VisaoGeral';
import { DatasEtapa } from './v2/DatasEtapa';
import { ProdutoEtapa } from './v2/ProdutoEtapa';
import { TerrenoEtapa } from './v2/TerrenoEtapa';
import { ObraEtapa } from './v2/ObraEtapa';
import { DespesasEtapa } from './v2/DespesasEtapa';
import { CapitalEtapa } from './v2/CapitalEtapa';
import { FluxoEtapa } from './v2/FluxoEtapa';
import demoIcone from './v2/demo-icone.json';
import { confirmar, HospedeDialogo, pedirTexto } from './v2/dialogo';
import './v2/estilo-v2.css';

/** Protótipo publicado sem servidor: abre o ÍCONE e desliga salvar. */
const DEMO = import.meta.env.VITE_DEMO === '1';



type Salvamento = { estado: 'salvo' | 'pendente' | 'salvando' | 'erro' | 'conflito'; em?: Date; erro?: string };

const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function textoSalvamento(s: Salvamento, novo: boolean): string {
  if (s.estado === 'salvando') return 'salvando…';
  if (s.estado === 'pendente') return novo ? 'será salvo em instantes' : 'alterações sendo salvas…';
  if (s.estado === 'erro') return 'não foi possível salvar';
  if (s.estado === 'conflito') return 'alterado em outro lugar';
  return s.em ? `salvo às ${hora(s.em)}` : 'salvo';
}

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
  const [aberto, setAbertoEstado] = useState<Aberto | null>(DEMO ? { id: null, versao: 0, estudo: migrar(structuredClone(demoIcone)) } : null);
  // Cópia sempre atual do estudo aberto, para o salvamento automático e o desfazer não lerem estado velho.
  const abertoRef = useRef<Aberto | null>(aberto);
  const setAberto = useCallback((n: Aberto | null) => {
    abertoRef.current = n;
    setAbertoEstado(n);
  }, []);
  const [sujo, setSujo] = useState(false);
  const [salvamento, setSalvamento] = useState<Salvamento>({ estado: 'salvo' });
  const [aba, setAba] = useState<IdEtapa | 'json'>('visao');
  const ir = (id: IdEtapa | 'json') => {
    setAba(id);
    window.scrollTo({ top: 0 });
  };
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [versoes, setVersoes] = useState<Versao[] | null>(null);
  const [marcadas, setMarcadas] = useState<number[]>([]);
  const [comparacao, setComparacao] = useState<LinhaComparacao[] | null>(null);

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
      if (sujo && !DEMO) ev.preventDefault();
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

  // ---- Desfazer / refazer -------------------------------------------------
  // Edições seguidas em menos de 1 s (digitação) viram um passo só.
  const pilhaDesfazer = useRef<Estudo[]>([]);
  const pilhaRefazer = useRef<Estudo[]>([]);
  const ultimaEdicao = useRef(0);
  const [, setPilhas] = useState(0);
  const limparPilhas = () => {
    pilhaDesfazer.current = [];
    pilhaRefazer.current = [];
    setPilhas((x) => x + 1);
  };

  const set = useCallback(
    (f: (d: Estudo) => void) => {
      const a = abertoRef.current;
      if (!a) return;
      const d = structuredClone(a.estudo);
      f(d);
      const agora = Date.now();
      if (agora - ultimaEdicao.current > 1000) {
        pilhaDesfazer.current.push(a.estudo);
        if (pilhaDesfazer.current.length > 200) pilhaDesfazer.current.shift();
      }
      ultimaEdicao.current = agora;
      pilhaRefazer.current = [];
      setPilhas((x) => x + 1);
      setAberto({ ...a, estudo: d });
      setSujo(true);
      setSalvamento((s) => (s.estado === 'salvo' ? { ...s, estado: 'pendente' } : s));
    },
    [setAberto],
  );

  const passo = useCallback(
    (de: React.MutableRefObject<Estudo[]>, para: React.MutableRefObject<Estudo[]>) => {
      const a = abertoRef.current;
      const anterior = de.current.pop();
      if (!a || !anterior) return;
      para.current.push(a.estudo);
      ultimaEdicao.current = 0;
      setPilhas((x) => x + 1);
      setAberto({ ...a, estudo: anterior });
      setSujo(true);
    },
    [setAberto],
  );
  const desfazer = useCallback(() => passo(pilhaDesfazer, pilhaRefazer), [passo]);
  const refazer = useCallback(() => passo(pilhaRefazer, pilhaDesfazer), [passo]);

  // ---- Salvamento automático -------------------------------------------------
  const emVoo = useRef<Promise<void> | null>(null);
  const salvarAgora = useCallback(
    async (marco?: string): Promise<boolean> => {
      if (DEMO) return true;
      while (emVoo.current) await emVoo.current;
      const a = abertoRef.current;
      if (!a) return true;
      const enviado = a.estudo;
      let ok = true;
      setSalvamento((s) => ({ ...s, estado: 'salvando' }));
      const p = (async () => {
        try {
          const s = a.id ? await api.salvar(a.id, a.versao, enviado, marco) : await api.criar(enviado);
          const atual = abertoRef.current;
          if (atual) setAberto({ ...atual, id: s.id, versao: s.versao });
          const mudouDepois = abertoRef.current?.estudo !== enviado;
          setSujo(mudouDepois);
          setSalvamento({ estado: mudouDepois ? 'pendente' : 'salvo', em: new Date() });
          recarregarLista();
        } catch (e) {
          ok = false;
          if (e instanceof NaoAutenticado) setAutenticado(false);
          else if (e instanceof ErroHttp && e.status === 409) setSalvamento({ estado: 'conflito', erro: e.message });
          else setSalvamento({ estado: 'erro', erro: e instanceof Error ? e.message : String(e) });
        }
      })();
      emVoo.current = p;
      await p;
      emVoo.current = null;
      return ok;
    },
    [recarregarLista, setAberto],
  );

  useEffect(() => {
    if (DEMO || !sujo || !aberto) return;
    if (salvamento.estado === 'conflito' || salvamento.estado === 'erro') return;
    const t = setTimeout(() => void salvarAgora(), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto?.estudo, sujo, salvamento.estado]);

  /** Antes de trocar de estudo: grava o que falta; se não der, pergunta se descarta. */
  const podeTrocar = async () => {
    if (DEMO || !sujo) return true;
    if (salvamento.estado !== 'conflito' && (await salvarAgora())) return true;
    return confirmar('As últimas alterações não foram gravadas', {
      texto: 'Não foi possível salvar este estudo agora. Se continuar, as alterações desde o último salvamento serão perdidas. Para não perder, cancele e use Exportar.',
      confirmar: 'Descartar e continuar',
      perigo: true,
    });
  };

  const carregar = (n: Aberto, sujoInicial: boolean) => {
    setAberto(n);
    setSujo(sujoInicial);
    setSalvamento({ estado: sujoInicial ? 'pendente' : 'salvo' });
    setVersoes(null);
    limparPilhas();
  };

  const abrir = async (id: string) => {
    if (!(await podeTrocar())) return;
    try {
      const s = await api.abrir(id);
      carregar({ id: s.id, versao: s.versao, estudo: migrar(s.dados) }, false);
    } catch (e) {
      tratar(e);
    }
  };

  const marcarVersao = async () => {
    if (!aberto) return;
    if (DEMO) {
      setMsg({ tipo: 'ok', texto: 'Protótipo: salvar está desligado. As alterações valem só nesta tela.' });
      return;
    }
    const rotulo = await pedirTexto({
      titulo: 'Marcar versão',
      texto: 'O estudo já é salvo sozinho. Marcar uma versão guarda um retrato com nome, para voltar ou comparar depois.',
      rotulo: 'Nome da versão',
      dica: 'Ex.: "Apresentado ao sócio", "Antes de mudar o preço"',
      confirmar: 'Marcar',
    });
    if (!rotulo) return;
    if (await salvarAgora(rotulo)) setMsg({ tipo: 'ok', texto: `Versão "${rotulo}" marcada.` });
  };

  useEffect(() => {
    const atalho = (ev: KeyboardEvent) => {
      if (!(ev.ctrlKey || ev.metaKey)) return;
      const k = ev.key.toLowerCase();
      if (k === 's') {
        ev.preventDefault();
        void salvarAgora();
        return;
      }
      if ((ev.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (k === 'z' && !ev.shiftKey) {
        ev.preventDefault();
        desfazer();
      } else if (k === 'y' || (k === 'z' && ev.shiftKey)) {
        ev.preventDefault();
        refazer();
      }
    };
    window.addEventListener('keydown', atalho);
    return () => window.removeEventListener('keydown', atalho);
  }, [salvarAgora, desfazer, refazer]);

  const novo = async () => {
    if (!(await podeTrocar())) return;
    const e = migrar(structuredClone(modelo));
    e.nome = 'Novo estudo';
    carregar({ id: null, versao: 0, estudo: e }, true);
    setAba('datas');
  };

  const importar = async () => {
    if (!(await podeTrocar())) return;
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const e = lerArquivo(await f.text(), f.name);
        carregar({ id: null, versao: 0, estudo: e }, true);
        setAba('visao');
        setMsg({ tipo: 'ok', texto: 'Importado e salvo como estudo novo. Confira as etapas.' });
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

  const duplicar = async () => {
    if (!aberto) return;
    // Em conflito, a cópia é justamente o jeito de não perder o que está na tela.
    if (salvamento.estado !== 'conflito' && !(await podeTrocar())) return;
    carregar({ id: null, versao: 0, estudo: { ...structuredClone(aberto.estudo), nome: `${aberto.estudo.nome} (cópia)` } }, true);
    setMsg({ tipo: 'ok', texto: 'Cópia criada e salva como estudo novo. O original não muda.' });
  };

  const recarregarDoServidor = async () => {
    if (!aberto?.id) return;
    try {
      const s = await api.abrir(aberto.id);
      carregar({ id: s.id, versao: s.versao, estudo: migrar(s.dados) }, false);
    } catch (e) {
      tratar(e);
    }
  };

  const comparar = async () => {
    if (!aberto?.id || !versoes) return;
    try {
      const itens: { nome: string; estudo: unknown }[] = [{ nome: 'Atual', estudo: aberto.estudo }];
      for (const n of [...marcadas].sort((a, b) => b - a)) {
        const v = versoes.find((x) => x.versao === n);
        const x = await api.versao(aberto.id, n);
        itens.push({ nome: v?.rotulo ? v.rotulo : `nº ${n}`, estudo: migrar(x.dados) });
      }
      setComparacao(compararEstudos(itens));
    } catch (e) {
      tratar(e);
    }
  };

  const restaurar = async (v: Versao) => {
    if (!aberto?.id) return;
    const ok = await confirmar(`Voltar o estudo para a versão ${v.rotulo ? `"${v.rotulo}"` : v.versao}?`, {
      texto: 'O conteúdo atual é guardado antes no histórico como "Antes de restaurar", então dá para voltar atrás.',
      confirmar: 'Restaurar',
    });
    if (!ok) return;
    try {
      if (!(await salvarAgora(`Antes de restaurar a versão ${v.versao}`))) return;
      const x = await api.versao(aberto.id, v.versao);
      set((d) => {
        for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k];
        Object.assign(d, migrar(x.dados));
      });
      setVersoes(null);
      setMsg({ tipo: 'ok', texto: `Estudo restaurado para a versão ${v.versao}.` });
    } catch (e) {
      tratar(e);
    }
  };

  if (autenticado === false) return <Entrar onOk={recarregarLista} />;

  const r = calculo.r;
  const e = aberto?.estudo;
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
              {DEMO ? 'protótipo · dados do ÍCONE · alterações valem só nesta tela' : (
                <span className={`salvamento ${salvamento.estado}`}>{textoSalvamento(salvamento, !aberto.id)}</span>
              )}
            </span>
          </div>
        ) : (
          <div className="barra-estudo" />
        )}
        <div className="barra-acoes">
          {aberto && (
            <>
              <button className="barra-botao" onClick={desfazer} disabled={!pilhaDesfazer.current.length} title="Desfazer (Ctrl+Z)">
                ↶ Desfazer
              </button>
              <button className="barra-botao" onClick={refazer} disabled={!pilhaRefazer.current.length} title="Refazer (Ctrl+Y)">
                ↷ Refazer
              </button>
              <button className="barra-botao" onClick={() => window.print()} title="Imprime ou salva em PDF (A4) a página aberta">
                Imprimir
              </button>
              <button className="barra-botao" onClick={marcarVersao} title="Guarda um retrato do estudo com nome">
                Marcar versão
              </button>
              <button className="barra-botao" onClick={() => void duplicar()}>
                Duplicar
              </button>
              <button className="barra-botao" onClick={exportar}>
                Exportar
              </button>
              {aberto.id && (
                <button className="barra-botao" onClick={() => api.versoes(aberto.id!).then(setVersoes).catch(tratar)}>
                  Histórico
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
              <Botao tipo="leve" onClick={() => void novo()}>
                + novo
              </Botao>
              <Botao tipo="leve" onClick={() => void importar()}>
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
        {salvamento.estado === 'conflito' && (
          <div className="aviso erro">
            <b>Este estudo foi alterado em outro lugar</b> (outra aba ou outro computador), por isso o salvamento automático parou. {salvamento.erro}
            <div className="aviso-acoes">
              <Botao onClick={recarregarDoServidor}>Abrir a versão do servidor (descarta o que está nesta tela)</Botao>
              <Botao onClick={duplicar}>Guardar o desta tela como cópia</Botao>
            </div>
          </div>
        )}
        {salvamento.estado === 'erro' && (
          <div className="aviso erro">
            Não foi possível salvar: {salvamento.erro}
            <div className="aviso-acoes">
              <Botao onClick={() => void salvarAgora()}>Tentar de novo</Botao>
              <Botao onClick={exportar}>Exportar arquivo por segurança</Botao>
            </div>
          </div>
        )}
        {versoes && aberto && (
          <div className="versoes">
            <b>Histórico do estudo</b>
            <p className="nota">
              O estudo é salvo sozinho a cada alteração. O histórico guarda um retrato a cada 15 minutos de trabalho e toda versão marcada com nome.
            </p>
            <table className="tabela-versoes">
              <tbody>
                {versoes.map((v) => (
                  <tr key={v.versao} className={v.rotulo ? 'marcada' : ''}>
                    <td>
                      {v.versao !== aberto.versao && (
                        <input
                          type="checkbox"
                          title="comparar com o atual"
                          checked={marcadas.includes(v.versao)}
                          onChange={(ev) =>
                            setMarcadas((m) => (ev.target.checked ? [...m, v.versao].slice(-4) : m.filter((x) => x !== v.versao)))
                          }
                        />
                      )}
                    </td>
                    <td>{new Date(v.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                    <td>{v.rotulo ? <b>{v.rotulo}</b> : <span className="cinza">automático</span>}</td>
                    <td className="cinza">nº {v.versao}</td>
                    <td>
                      {v.versao === aberto.versao ? (
                        <span className="cinza">atual</span>
                      ) : (
                        <button className="link" onClick={() => void restaurar(v)}>
                          restaurar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="linha-campos" style={{ gap: 8, marginTop: 8 }}>
              <Botao tipo="leve" onClick={() => void comparar()} disabled={!marcadas.length}>
                comparar {marcadas.length ? `${marcadas.length} ${marcadas.length > 1 ? 'versões' : 'versão'}` : 'versões marcadas'} com o atual
              </Botao>
              <Botao
                tipo="leve"
                onClick={() => {
                  setVersoes(null);
                  setComparacao(null);
                  setMarcadas([]);
                }}
              >
                fechar
              </Botao>
            </div>
            {comparacao && <ComparacaoVersoes linhas={comparacao} mesBase={aberto.estudo.mesBase} />}
          </div>
        )}
        {!aberto || !e ? (
          <div className="vazio">
            <p>Abra um estudo, crie um novo a partir do modelo da planilha ou importe um arquivo.</p>
          </div>
        ) : (
          <div className="folha">
            <div className="so-impressao cabecalho-impressao">
              <div>
                <b>NEOCUB</b> Desenvolvimento Imobiliário
              </div>
              <div>
                Estudo de viabilidade · <b>{e.nome}</b>
                {e.local ? ` · ${e.local}` : ''} · impresso em {new Date().toLocaleDateString('pt-BR')}
                {aberto.id ? ` · versão nº ${aberto.versao}` : ''}
              </div>
            </div>
            {calculo.erro && <div className="aviso erro">O estudo não pôde ser calculado: {calculo.erro}</div>}
            {aba === 'visao' && r && <VisaoGeral r={r} e={e} ir={ir} />}
            {aba === 'datas' && <DatasEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'mix' && <ProdutoEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'terreno' && <TerrenoEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'obra' && <ObraEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'vendas' && <VendasEtapa e={e} set={set} r={r} />}
            {aba === 'despesas' && <DespesasEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'capital' && <CapitalEtapa e={e} set={set} r={r} ir={ir} />}
            {aba === 'fluxo' && r && <FluxoEtapa r={r} e={e} ir={ir} />}
            {aba === 'resultado' && r && <ResultadoEtapa r={r} e={e} set={set} />}
            {aba === 'indicadores' && r && <IndicadoresEtapa r={r} e={e} ir={ir} />}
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
      <HospedeDialogo />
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
