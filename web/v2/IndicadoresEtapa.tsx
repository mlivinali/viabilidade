import { useMemo, useState, type CSSProperties } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import { equilibrios, type Equilibrios, type Metrica as MetricaEq } from '../../src/motor/equilibrio';
import { cenarios, CENARIOS_PADRAO, tornado, type Estresse, type LinhaCenario } from '../../src/motor/estresse';
import { matrizSensibilidade, type CelulaSensibilidade } from '../../src/motor/sensibilidade';
import { PREMISSAS_PADRAO, simular, type ResultadoSimulacao } from '../../src/motor/simulacao';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct, rotuloMes } from '../formato';
import { NumInput } from '../ui';
import { ETAPAS, type IdEtapa } from './etapas';
import { Ajuda, Bloco, CabecalhoEtapa, ComoFunciona, Conferencia, RessalvasDaEtapa, Segmentado } from './moldura';

type Metrica = 'vpl' | 'lucro' | 'margem' | 'mirrAa' | 'exposicaoMaxima';
const METRICAS: [Metrica, string, (c: CelulaSensibilidade) => string][] = [
  ['vpl', 'VPL', (c) => moeda(c.vpl)],
  ['lucro', 'Lucro', (c) => moeda(c.lucro)],
  ['margem', 'Margem', (c) => pct(c.margem, 1)],
  ['mirrAa', 'TIR mod.', (c) => (c.mirrAa === null ? '—' : pct(c.mirrAa, 1))],
  ['exposicaoMaxima', 'Exposição', (c) => moeda(Math.abs(c.exposicaoMaxima))],
];

const lerLista = (s: string) =>
  s
    .split(/[;\s]+/)
    .map((x) => Number(x.replace(',', '.')))
    .filter((x) => Number.isFinite(x))
    .map((x) => x / 100);

export function IndicadoresEtapa({ r, e, ir }: { r: Resultado; e: Estudo; ir: (id: IdEtapa) => void }) {
  const etapa = ETAPAS.find((x) => x.id === 'indicadores')!;
  const i = r.indicadores;
  const fl = r.fluxo.exposicaoOperacional;
  const n = fl.length;
  const tmaAm = i.tmaAm;
  // TIR modificada passo a passo: saídas a valor presente, entradas a valor futuro, ambas à TMA.
  const vpSaidas = fl.reduce((a, x, k) => (x < 0 ? a - x / (1 + tmaAm) ** k : a), 0);
  const vfEntradas = fl.reduce((a, x, k) => (x > 0 ? a + x * (1 + tmaAm) ** (n - 1 - k) : a), 0);

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="indicadores" />
      <ComoFunciona>
        <p>
          Os indicadores dizem se o negócio vale a pena; a <b>sensibilidade</b> diz o quanto essa conclusão aguenta se as premissas mudarem. Cada análise desta
          página recalcula o estudo inteiro com a mudança indicada, sem alterar o estudo salvo.
        </p>
        <p>
          As variações e premissas desta página são pontos de partida para teste, não estatísticas de mercado. Ajuste os passos para o que faz sentido no
          seu caso.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="Como os indicadores são calculados" subtitulo="As contas do VPL e da TIR modificada com os números deste estudo.">
        <div className="passos">
          <div className="passo">
            <h4>VPL</h4>
            <ol>
              <li>
                TMA de {pct(e.tmaAa, 2)} ao ano = <b>{pct(tmaAm, 4)} ao mês</b> ((1 + TMA)^(1/12) − 1)
              </li>
              <li>Cada mês do fluxo com o banco é dividido por (1 + TMA mensal)^mês</li>
              <li>
                Soma dos {n} meses: <b>VPL = {moeda(i.vpl)}</b>
              </li>
            </ol>
            <p className="nota">{i.vpl >= 0 ? 'Positivo: o negócio rende mais que a TMA.' : 'Negativo: o negócio rende menos que a TMA.'}</p>
          </div>
          <div className="passo">
            <h4>TIR modificada</h4>
            <ol>
              <li>
                Saídas trazidas a valor presente pela TMA: <b>{moeda(vpSaidas)}</b>
              </li>
              <li>
                Entradas levadas ao último mês pela TMA: <b>{moeda(vfEntradas)}</b>
              </li>
              <li>
                Mensal = ({moeda(vfEntradas)} ÷ {moeda(vpSaidas)})^(1/{n - 1}) − 1 = <b>{i.mirrAm === null ? '—' : pct(i.mirrAm, 4)}</b>
              </li>
              <li>
                Anual = (1 + mensal)¹² − 1 = <b>{i.mirrAa === null ? '—' : pct(i.mirrAa, 2)}</b>
              </li>
            </ol>
            <p className="nota">
              {i.tirConfiavel ? '' : `A TIR comum não é usada: o fluxo troca de sinal ${i.trocasDeSinal} vezes. `}
              Os valores podem diferir na última casa por arredondamento.
            </p>
          </div>
          <div className="passo">
            <h4>Exposição e payback</h4>
            <ul>
              <li>
                Exposição máxima: <b>{moeda(Math.abs(i.exposicaoMaxima))}</b>
              </li>
              <li>
                Lucro ÷ exposição: <b>{i.retornoSobreExposicao === null ? '—' : pct(i.retornoSobreExposicao, 1)}</b>{' '}
                <Ajuda>Quanto o negócio devolve de lucro por real de caixa próprio no pior momento.</Ajuda>
              </li>
              <li>
                Payback simples: <b>{i.paybackSimples ? rotuloMes(e.mesBase, i.paybackSimples) : '—'}</b>{' '}
                <Ajuda>Primeiro mês em que o caixa acumulado volta a ser positivo.</Ajuda>
              </li>
              <li>
                Payback definitivo: <b>{i.paybackDefinitivo ? rotuloMes(e.mesBase, i.paybackDefinitivo) : '—'}</b>{' '}
                <Ajuda>Mês a partir do qual o caixa acumulado não fica mais negativo.</Ajuda>
              </li>
            </ul>
          </div>
        </div>
      </Bloco>

      <Tornado e={e} />
      <Matriz e={e} />
      <PontosEquilibrio e={e} ir={ir} />
      <Cenarios e={e} />
      <Simulacao e={e} r={r} />

      <Conferencia
        itens={[
          { rotulo: 'VPL', valor: moeda(i.vpl), estado: i.vpl >= 0 ? 'ok' : 'alerta' },
          { rotulo: 'TIR modificada', valor: i.mirrAa === null ? '—' : `${pct(i.mirrAa, 1)} a.a.`, estado: i.mirrAa !== null && i.mirrAa >= e.tmaAa ? 'ok' : 'alerta' },
          { rotulo: 'Exposição máxima', valor: moeda(Math.abs(i.exposicaoMaxima)) },
          { rotulo: 'Lucro ÷ exposição', valor: i.retornoSobreExposicao === null ? '—' : pct(i.retornoSobreExposicao, 1) },
        ]}
      />
    </>
  );
}

type MetTornado = 'lucro' | 'vpl' | 'exposicaoMaxima';
const MET_TORNADO: [MetTornado, string][] = [
  ['lucro', 'Lucro'],
  ['vpl', 'VPL'],
  ['exposicaoMaxima', 'Exposição máxima'],
];

function Tornado({ e }: { e: Estudo }) {
  const [met, setMet] = useState<MetTornado>('lucro');
  const dados = useMemo(() => {
    try {
      return { barras: tornado(e), base: cenarios(e, [{ nome: 'Base', estresse: {} }])[0] };
    } catch {
      return null;
    }
  }, [e]);
  if (!dados) return null;
  // Exposição é custo: mais exposição é pior, então o sinal é invertido para "melhor/pior".
  const val = (x: LinhaCenario) => (met === 'exposicaoMaxima' ? Math.abs(x.exposicaoMaxima) : x[met]);
  const vBase = val(dados.base);
  const linhas = dados.barras
    .map((b) => ({ b, dA: val(b.desfavoravel) - vBase, dB: val(b.favoravel) - vBase }))
    .sort((x, y) => Math.max(Math.abs(y.dA), Math.abs(y.dB)) - Math.max(Math.abs(x.dA), Math.abs(x.dB)));
  const maior = Math.max(1, ...linhas.flatMap((l) => [Math.abs(l.dA), Math.abs(l.dB)]));
  const nomeMet = MET_TORNADO.find((x) => x[0] === met)![1];
  const ruim = (d: number) => (met === 'exposicaoMaxima' ? d > 0 : d < 0);
  const semTempo = (e.tmaAa ?? 0) === 0 && !e.indexacao?.ativa;
  return (
    <Bloco n={2} titulo="Qual variável pesa mais" subtitulo={`Efeito de cada variável sozinha sobre ${nomeMet.toLowerCase()} (base ${moeda(vBase)}). Da que mais mexe para a que menos mexe.`}>
      <div className="linha-campos" style={{ marginBottom: 10 }}>
        <Segmentado valor={met} opcoes={MET_TORNADO} onChange={setMet} />
      </div>
      <div className="tornado">
        <div className="tornado-legenda">
          <span>
            <i style={{ background: '#DA795B' }} /> cenário desfavorável
          </span>
          <span>
            <i style={{ background: '#2F5DA8' }} /> cenário favorável
          </span>
        </div>
        {linhas.map(({ b, dA, dB }) => {
          const w = (d: number) => `${(Math.abs(d) / maior) * 50}%`;
          const lado = (d: number, cor: string) => (
            <span className="tornado-barra" style={{ width: w(d), background: cor, [d < 0 ? 'right' : 'left']: '50%' } as CSSProperties} />
          );
          return (
            <div key={b.variavel} className="tornado-linha" title={`${b.variavel}: ${nomeMet.toLowerCase()} de ${moeda(val(b.desfavoravel))} a ${moeda(val(b.favoravel))}`}>
              <div className="tornado-nome">{b.variavel}</div>
              <div className="tornado-trilho">
                {lado(dA, '#DA795B')}
                {lado(dB, '#2F5DA8')}
                <span className="tornado-eixo" />
              </div>
              <div className="tornado-valores">
                <span className={ruim(dA) ? 'neg' : ''}>{moeda(dA)}</span> / <span className={ruim(dB) ? 'neg' : ''}>{moeda(dB)}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="nota">
        Variação em relação ao caso base; à direita do eixo o valor sobe, à esquerda desce
        {met === 'exposicaoMaxima' ? ' (na exposição, subir é pior)' : ''}. Variáveis sem efeito ficam no fim, com barra zero.
        {semTempo && met !== 'exposicaoMaxima'
          ? ' Com TMA 0% e sem correção monetária, mudar prazos (vendas, obra) não muda lucro nem VPL: o efeito do tempo aparece na exposição máxima.'
          : ''}
      </p>
    </Bloco>
  );
}

function Matriz({ e }: { e: Estudo }) {
  const [met, setMet] = useState<Metrica>('vpl');
  const [txtPreco, setTxtPreco] = useState('-10 -5 0 5 10');
  const [txtCusto, setTxtCusto] = useState('-10 -5 0 5 10');
  const precos = lerLista(txtPreco);
  const custos = lerLista(txtCusto);
  const chave = `${precos.join()}|${custos.join()}`;
  const m = useMemo(() => {
    try {
      return matrizSensibilidade(e, precos, custos);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, chave]);
  const fmt = METRICAS.find((x) => x[0] === met)![2];
  const crit = e.criterios ?? {};
  const limite: Record<Metrica, { ok: (c: CelulaSensibilidade) => boolean | null; texto: string }> = {
    vpl: { ok: (c) => c.vpl >= 0, texto: 'VPL maior ou igual a zero' },
    lucro: { ok: (c) => c.lucro >= 0, texto: 'lucro maior ou igual a zero' },
    margem: {
      ok: (c) => c.margem >= (crit.margemMinima ?? 0),
      texto: crit.margemMinima !== undefined ? `margem de pelo menos ${pct(crit.margemMinima, 1)} (critério do estudo)` : 'margem positiva (critério de margem não definido)',
    },
    mirrAa: { ok: (c) => (c.mirrAa === null ? false : c.mirrAa >= (e.tmaAa ?? 0)), texto: `TIR modificada de pelo menos a TMA (${pct(e.tmaAa ?? 0, 2)})` },
    exposicaoMaxima: {
      ok: (c) => (crit.exposicaoMaximaAceitavel === undefined ? null : Math.abs(c.exposicaoMaxima) <= crit.exposicaoMaximaAceitavel),
      texto:
        crit.exposicaoMaximaAceitavel !== undefined
          ? `exposição de até ${moeda(crit.exposicaoMaximaAceitavel)} (critério do estudo)`
          : 'sem cor: exposição máxima aceitável não definida em Datas e critérios',
    },
  };
  const base = m?.flat().find((c) => c.variacaoPreco === 0 && c.variacaoCusto === 0);
  const sinal = (v: number) => (v > 0 ? '+' : '') + pct(v, 0);
  return (
    <Bloco n={3} titulo="Preço de venda × custo de obra" subtitulo="Cada célula recalcula o estudo com as duas variações. A cor diz se o indicador escolhido atende ao limite.">
      <div className="linha-campos" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 10 }}>
        <Segmentado valor={met} opcoes={METRICAS.map(([k, nn]) => [k, nn] as [Metrica, string])} onChange={setMet} />
        <label className="linha-campos">
          Passos do preço (%) <input value={txtPreco} onChange={(ev) => setTxtPreco(ev.target.value)} style={{ width: 160 }} />
        </label>
        <label className="linha-campos">
          Passos do custo (%) <input value={txtCusto} onChange={(ev) => setTxtCusto(ev.target.value)} style={{ width: 160 }} />
        </label>
      </div>
      {m && (
        <div className="rolagem-x">
          <table className="tabela-v2 matriz-v2">
            <thead>
              <tr>
                <th>Preço ↓ · Custo →</th>
                {custos.map((c, k) => (
                  <th key={k} className="dir">
                    {sinal(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.map((linha, k) => (
                <tr key={k}>
                  <th>{sinal(precos[k])}</th>
                  {linha.map((c, j) => {
                    const ok = limite[met].ok(c);
                    return (
                      <td key={j} className={`dir ${ok === null ? '' : ok ? 'viavel' : 'inviavel'} ${c.variacaoPreco === 0 && c.variacaoCusto === 0 ? 'base' : ''}`}>
                        {ok === null ? '' : ok ? '✓ ' : '✕ '}
                        {fmt(c)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="nota">
        Cor: {limite[met].texto}. Célula com borda = estudo como está. Preço varia o preço por m² de todas as tipologias; custo varia custo por m², projetos,
        infraestrutura e verbas. Separe os passos por espaço.
        {base && !base.viavel && ' A conclusão completa do estudo (com ressalvas e critérios) continua na página Resultado do negócio.'}
      </p>
    </Bloco>
  );
}

function PontosEquilibrio({ e, ir }: { e: Estudo; ir: (id: IdEtapa) => void }) {
  const [alvo, setAlvo] = useState<MetricaEq>(e.criterios?.margemMinima !== undefined ? 'MARGEM' : 'VPL');
  const [res, setRes] = useState<{ chave: string; eq: Equilibrios } | null>(null);
  const [erro, setErro] = useState('');
  const chave = `${alvo}|${JSON.stringify(e).length}`;
  const valorAlvo = alvo === 'MARGEM' ? (e.criterios?.margemMinima ?? 0) : 0;
  const calcularAgora = () => {
    try {
      setRes({ chave, eq: equilibrios(e, { metrica: alvo, valor: valorAlvo }) });
      setErro('');
    } catch (x) {
      setErro(x instanceof Error ? x.message : String(x));
    }
  };
  const eq = res && res.chave === chave ? res.eq : null;
  return (
    <Bloco n={4} titulo="Até onde o negócio aguenta" subtitulo="O valor de cada variável que leva o estudo exatamente ao limite escolhido, com as outras no caso base.">
      <div className="linha-campos" style={{ gap: 12, marginBottom: 10 }}>
        <span>Limite:</span>
        <Segmentado
          valor={alvo}
          opcoes={[
            ['VPL', 'VPL zero'],
            ['MARGEM', `margem ${pct(e.criterios?.margemMinima ?? 0, 1)}`],
            ['LUCRO', 'lucro zero'],
          ]}
          onChange={setAlvo}
        />
        <button className="botao leve" onClick={calcularAgora}>
          {eq ? 'recalcular' : 'calcular'}
        </button>
      </div>
      {alvo === 'MARGEM' && e.criterios?.margemMinima === undefined && (
        <p className="nota">
          Sem margem mínima definida, o limite é margem zero. Defina a margem mínima em{' '}
          <button className="link-v2" onClick={() => ir('datas')}>
            Datas e critérios
          </button>
          .
        </p>
      )}
      {erro && <p className="alerta-v2">{erro}</p>}
      {!eq && !erro && <p className="cinza">Clique em calcular. Leva alguns instantes porque o estudo é recalculado várias vezes.</p>}
      {eq && (
        <>
          <table className="tabela-v2" style={{ maxWidth: 1000 }}>
            <tbody>
              {eq.pontos.map((p) => (
                <tr key={p.variavel}>
                  <td>
                    <b>{{ PRECO: 'Preço de venda', CUSTO: 'Custo de obra', TERRENO: 'Valor do terreno', VELOCIDADE: 'Velocidade de vendas' }[p.variavel]}</b>
                  </td>
                  <td>{p.leitura}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="indicadores-linha">
            {eq.precoMedioM2Minimo !== null && (
              <span>
                Preço médio mínimo: <b>{moeda(eq.precoMedioM2Minimo)}/m²</b>
              </span>
            )}
            {eq.custoM2EquivalenteMaximo !== null && (
              <span>
                Custo máximo: <b>{moeda(eq.custoM2EquivalenteMaximo)}/m² equivalente</b>
              </span>
            )}
            {eq.terrenoMaximo !== null && (
              <span>
                Terreno máximo: <b>{moeda(eq.terrenoMaximo)}</b>
              </span>
            )}
          </div>
        </>
      )}
    </Bloco>
  );
}

function Cenarios({ e }: { e: Estudo }) {
  const [defs, setDefs] = useState(() => structuredClone(CENARIOS_PADRAO));
  const linhas = useMemo(() => {
    try {
      return cenarios(e, defs);
    } catch {
      return null;
    }
  }, [e, defs]);
  const campos: [keyof Estresse, string, number, boolean][] = [
    ['preco', 'Preço (%)', 100, true],
    ['custo', 'Custo de obra (%)', 100, true],
    ['velocidadeFator', 'Vendas (× tempo)', 1, false],
    ['atrasoObraMeses', 'Atraso da obra (meses)', 1, false],
  ];
  const rot = { VIAVEL: 'viável', VIAVEL_COM_PENDENCIAS: 'viável com pendências', INVIAVEL: 'não viável' } as const;
  return (
    <Bloco n={5} titulo="Cenários" subtitulo="Várias premissas mudando juntas. Os valores dos cenários podem ser editados e não alteram o estudo.">
      <div className="rolagem-x">
        <table className="tabela-v2" style={{ maxWidth: 1000 }}>
          <thead>
            <tr>
              <th />
              {defs.map((d, k) => (
                <th key={k} className="dir">
                  {d.nome}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {campos.map(([k, rotulo, esc]) => (
              <tr key={k}>
                <td className="cinza">{rotulo}</td>
                {defs.map((d, j) => (
                  <td key={j} className="dir">
                    {d.nome === 'Base' ? (
                      <span className="cinza">—</span>
                    ) : (
                      <NumInput
                        valor={(d.estresse[k] as number | undefined) ?? (k === 'velocidadeFator' ? 1 : 0)}
                        escala={esc}
                        casas={2}
                        largura={70}
                        onChange={(v) =>
                          setDefs((x) => {
                            const n = structuredClone(x);
                            (n[j].estresse as Record<string, number>)[k] = v ?? 0;
                            return n;
                          })
                        }
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {linhas && (
              <>
                {(
                  [
                    ['Lucro', (x: LinhaCenario) => moeda(x.lucro)],
                    ['Margem', (x: LinhaCenario) => pct(x.margem, 1)],
                    ['VPL', (x: LinhaCenario) => moeda(x.vpl)],
                    ['Exposição máxima', (x: LinhaCenario) => moeda(Math.abs(x.exposicaoMaxima))],
                    ['Lucro ÷ exposição', (x: LinhaCenario) => (x.retornoSobreExposicao === null ? '—' : pct(x.retornoSobreExposicao, 1))],
                    ['Conclusão', (x: LinhaCenario) => rot[x.classificacao]],
                  ] as [string, (x: LinhaCenario) => string][]
                ).map(([nome, f]) => (
                  <tr key={nome} className={nome === 'Lucro' ? 'separa' : ''}>
                    <td>
                      <b>{nome}</b>
                    </td>
                    {linhas.map((x, k) => (
                      <td key={k} className="dir">
                        {f(x)}
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>
      <p className="nota">
        “Vendas (× tempo)”: 1,5 = vendas levam 50% mais tempo; 0,85 = 15% mais rápidas. A linha “Conclusão” usa os mesmos critérios e ressalvas da página
        Resultado do negócio: se o caso base já está “não viável” por ressalva ou critério não preenchido, os outros cenários também ficam.
      </p>
    </Bloco>
  );
}

function Simulacao({ e, r }: { e: Estudo; r: Resultado }) {
  const [res, setRes] = useState<ResultadoSimulacao | null>(null);
  const [rodando, setRodando] = useState(false);
  const [erro, setErro] = useState('');
  const p = PREMISSAS_PADRAO;
  const rodar = () => {
    setRodando(true);
    setTimeout(() => {
      try {
        setRes(simular(e, { rodadas: 500 }));
        setErro('');
      } catch (x) {
        setErro(x instanceof Error ? x.message : String(x));
      }
      setRodando(false);
    }, 30);
  };
  const tri = (t: { min: number; moda: number; max: number }, esc = 100, suf = '%') =>
    `${(t.min * esc).toLocaleString('pt-BR')}${suf} / ${(t.moda * esc).toLocaleString('pt-BR')}${suf} / ${(t.max * esc).toLocaleString('pt-BR')}${suf}`;
  return (
    <Bloco n={6} titulo="Simulação de risco" subtitulo="500 combinações sorteadas das premissas abaixo (mínimo / mais provável / máximo).">
      <ul className="premissas-sim">
        <li>Preço: {tri(p.preco)}</li>
        <li>Custo de obra: {tri(p.custo)}</li>
        <li>Vendas (× tempo): {tri(p.velocidadeFator, 1, '×')}</li>
        <li>Atraso da obra: {tri(p.atrasoObraMeses, 1, ' m')}</li>
      </ul>
      <button className="botao leve" disabled={rodando} onClick={rodar}>
        {rodando ? 'simulando…' : res ? 'simular de novo' : 'simular'}
      </button>
      {erro && <p className="alerta-v2">{erro}</p>}
      {res && (
        <>
          <table className="tabela-v2" style={{ maxWidth: 820, marginTop: 10 }}>
            <thead>
              <tr>
                <th />
                <th className="dir">
                  Ruim (P10) <Ajuda>Em 10% das combinações o resultado fica abaixo disto.</Ajuda>
                </th>
                <th className="dir">Mediana (P50)</th>
                <th className="dir">Bom (P90)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Lucro</td>
                <td className="dir">{moeda(res.lucro.p10)}</td>
                <td className="dir">{moeda(res.lucro.p50)}</td>
                <td className="dir">{moeda(res.lucro.p90)}</td>
              </tr>
              <tr>
                <td>Margem</td>
                <td className="dir">{pct(res.margem.p10, 1)}</td>
                <td className="dir">{pct(res.margem.p50, 1)}</td>
                <td className="dir">{pct(res.margem.p90, 1)}</td>
              </tr>
              <tr>
                <td>VPL</td>
                <td className="dir">{moeda(res.vpl.p10)}</td>
                <td className="dir">{moeda(res.vpl.p50)}</td>
                <td className="dir">{moeda(res.vpl.p90)}</td>
              </tr>
              <tr>
                <td>Exposição máxima</td>
                <td className="dir">{moeda(Math.abs(res.exposicaoMaxima.p10))}</td>
                <td className="dir">{moeda(Math.abs(res.exposicaoMaxima.p50))}</td>
                <td className="dir">{moeda(Math.abs(res.exposicaoMaxima.p90))}</td>
              </tr>
            </tbody>
          </table>
          <div className="indicadores-linha">
            <span>
              Chance de VPL negativo: <b>{pct(res.probVplNegativo, 0)}</b>
            </span>
            <span>
              Chance de prejuízo: <b>{pct(res.probPrejuizo, 0)}</b>
            </span>
            {res.probMargemAbaixoMinimo !== null && (
              <span>
                Chance de margem abaixo da mínima: <b>{pct(res.probMargemAbaixoMinimo, 0)}</b>
              </span>
            )}
            {r.conclusao.viavel && (
              <span>
                Chance de não ser viável: <b>{pct(res.probInviavel, 0)}</b>
              </span>
            )}
          </div>
          <p className="nota">
            As chances valem para as premissas acima, que são um ponto de partida e não estatística de mercado.
            {!r.conclusao.viavel &&
              ` A chance de não ser viável não é mostrada porque o estudo como está já não é viável por motivos que não dependem destas premissas (${r.conclusao.motivos.join(' ').toLowerCase()}).`}
          </p>
        </>
      )}
    </Bloco>
  );
}
