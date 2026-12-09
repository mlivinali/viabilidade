import { Fragment, useState } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import type { Estudo, LinhaVenda, PlanoPagamento, Velocidade } from '../../src/motor/tipos';
import { soma } from '../../src/motor/vetor';
import { novoId } from '../entrada/comum';
import { EditorLinha, planoPadrao, VendasExtras } from '../entrada/Vendas';
import { inteiro, moeda, pct, rotuloMes } from '../formato';
import { ETAPAS } from './etapas';
import { Ajuda, Bloco, CabecalhoEtapa, ComoFunciona, Conferencia, type ItemConferencia } from './moldura';

const n = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);

/** O plano de pagamento em palavras: "30% de entrada · 48 mensais somando 30% · repasse de 40%". */
export function planoEmPalavras(p: PlanoPagamento): string {
  const partes: string[] = [];
  if (p.sinalPct) partes.push(`${pct(p.sinalPct, 0)} de entrada`);
  const comp: [number | undefined, number | undefined, string, string][] = [
    [p.mensaisPct, p.nParcelas?.mensais, 'mensais', 'mensais até a entrega'],
    [p.trimestraisPct, p.nParcelas?.trimestrais, 'trimestrais', 'trimestrais até a entrega'],
    [p.semestraisPct, p.nParcelas?.semestrais, 'semestrais', 'semestrais até a entrega'],
    [p.anuaisPct, p.nParcelas?.anuais, 'anuais', 'anuais até a entrega'],
  ];
  for (const [v, q, nome, livre] of comp) if (v) partes.push(q ? `${q} ${nome} somando ${pct(v, 0)}` : `${livre} somando ${pct(v, 0)}`);
  const baloes = (p.baloes ?? []).reduce((a, b) => a + b.pct, 0);
  if (baloes) partes.push(`${(p.baloes ?? []).length} ${(p.baloes ?? []).length > 1 ? 'balões' : 'balão'} somando ${pct(baloes, 0)}`);
  const alocado = p.sinalPct + p.mensaisPct + (p.trimestraisPct ?? 0) + p.semestraisPct + p.anuaisPct + baloes;
  const repasse = Math.max(0, 1 - alocado);
  if (repasse > 1e-6) {
    const quando = p.repasseMesesAposObra ? `${p.repasseMesesAposObra} meses após a entrega` : 'na entrega';
    partes.push(`repasse de ${pct(repasse, 0)} ${quando}${(p.repasseParcelas ?? 1) > 1 ? ` em ${p.repasseParcelas}×` : ''}`);
  }
  if (p.carenciaMeses) partes.push(`carência de ${p.carenciaMeses} meses`);
  return partes.join(' · ') || 'sem plano';
}

function periodoDeVendas(v: Velocidade | undefined, mesBase: string): string {
  if (!v) return '—';
  const meses = Object.keys(v.vendasPct)
    .map(Number)
    .filter((m) => v.vendasPct[m]);
  if (!meses.length) return 'sem vendas';
  const a = Math.min(...meses), b = Math.max(...meses);
  return a === b ? `tudo em ${rotuloMes(mesBase, a)}` : `${rotuloMes(mesBase, a)} a ${rotuloMes(mesBase, b)} (${b - a + 1} meses)`;
}

const CORES = { entrada: 'var(--serie-terracota)', parcelas: 'var(--serie-azul)', repasse: 'var(--serie-verde)' };

/** Recebimento por ano, empilhado por componente do plano. */
function GraficoRecebimento({ r, e }: { r: Resultado; e: Estudo }) {
  const [hover, setHover] = useState<number | null>(null);
  const v = r.vendas;
  const H = r.fluxo.meses;
  const parcelas = Array.from({ length: H }, (_, i) => v.mensais[i] + v.trimestrais[i] + v.semestrais[i] + v.anuais[i] + v.baloes[i]);
  const [anoBase, mesBase0] = e.mesBase.split('-').map(Number);
  const anoDoMes = (m: number) => Math.floor((anoBase * 12 + (mesBase0 - 1) + m) / 12);
  const anos = [...new Set(Array.from({ length: H }, (_, i) => anoDoMes(i + 1)))];
  const porAno = anos.map((a) => {
    const idx = Array.from({ length: H }, (_, i) => i).filter((i) => anoDoMes(i + 1) === a);
    const s = (vet: number[]) => idx.reduce((acc, i) => acc + vet[i], 0);
    return { ano: a, entrada: s(v.sinal), parcelas: s(parcelas), repasse: s(v.repasse) };
  });
  const max = Math.max(...porAno.map((x) => x.entrada + x.parcelas + x.repasse), 1);
  const W = 960, Hh = 260, ml = 64, mr = 16, mt = 16, mb = 30;
  const larg = (W - ml - mr) / porAno.length;
  const bw = Math.min(72, larg * 0.6);
  const y = (val: number) => mt + (1 - val / max) * (Hh - mt - mb);
  const anoEntrega = anoDoMes(r.obra.mesFim);
  const passo = (() => {
    const bruto = max / 4;
    const p10 = 10 ** Math.floor(Math.log10(bruto));
    return [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= bruto)!;
  })();
  const ticks: number[] = [];
  for (let t = 0; t <= max; t += passo) ticks.push(t);
  return (
    <figure className="grafico-v2">
      <div className="legenda-v2">
        <span>
          <i style={{ background: CORES.entrada }} />
          Entrada
        </span>
        <span>
          <i style={{ background: CORES.parcelas }} />
          Parcelas e balões
        </span>
        <span>
          <i style={{ background: CORES.repasse }} />
          Repasse
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label="Recebimento das vendas por ano" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} className={t === 0 ? 'eixo-zero' : 'grade-linha'} />
            <text x={ml - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {(t / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi
            </text>
          </g>
        ))}
        {porAno.map((a, k) => {
          const cx = ml + larg * k + larg / 2;
          let topo = 0;
          const segs = (['entrada', 'parcelas', 'repasse'] as const).filter((c) => a[c] > 0.5);
          return (
            <g key={a.ano} onMouseEnter={() => setHover(k)}>
              <rect x={cx - larg / 2} width={larg} y={mt} height={Hh - mt - mb} fill="transparent" />
              {segs.map((c, j) => {
                const y1 = y(topo), y2 = y(topo + a[c]);
                topo += a[c];
                const ultimo = j === segs.length - 1;
                const h = Math.max(0, y1 - y2 - (j > 0 ? 2 : 0));
                return (
                  <g key={c}>
                    <rect x={cx - bw / 2} width={bw} y={y2} height={h} rx={ultimo ? 4 : 0} fill={CORES[c]} />
                    {ultimo && h > 4 && <rect x={cx - bw / 2} width={bw} y={y2 + h / 2} height={h / 2} fill={CORES[c]} />}
                  </g>
                );
              })}
              <text x={cx} y={Hh - 10} textAnchor="middle" className={`tick ${a.ano === anoEntrega ? 'forte' : ''}`}>
                {a.ano}
                {a.ano === anoEntrega ? ' · entrega' : ''}
              </text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="dica" style={{ left: `${((ml + larg * hover + larg / 2) / W) * 100}%` }}>
          <b>{porAno[hover].ano}</b>
          <div>
            <i style={{ background: CORES.entrada }} />
            Entrada: {moeda(porAno[hover].entrada)}
          </div>
          <div>
            <i style={{ background: CORES.parcelas }} />
            Parcelas e balões: {moeda(porAno[hover].parcelas)}
          </div>
          <div>
            <i style={{ background: CORES.repasse }} />
            Repasse: {moeda(porAno[hover].repasse)}
          </div>
        </div>
      )}
    </figure>
  );
}

export function VendasEtapa({ e, set, r }: { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null }) {
  const [aberta, setAberta] = useState<number | null>(null);
  const planos = e.catalogos?.planos ?? {};
  const velocidades = e.catalogos?.velocidades ?? {};
  const etapa = ETAPAS.find((x) => x.id === 'vendas')!;
  if (!r) return <CabecalhoEtapa etapa={etapa} />;
  const v = r.vendas;

  const unidPermuta = Object.values(r.mix.unidadesPermutadas).reduce((a, b) => a + b, 0);
  const unidEspeciais = e.vendas.personalizadas.reduce((a, p) => a + p.quantidade, 0);
  const semDestino = Object.values(v.unidadesSemDestino).reduce((a, b) => a + b, 0);
  const excedentes = Object.values(v.unidadesExcedentes).reduce((a, b) => a + b, 0);
  const unidLinhas = r.mix.unidades - unidPermuta - unidEspeciais - semDestino;
  const descontos = v.descontoLinhas + v.personalizadasDesconto;
  const aVenda = v.vgvPadrao + v.personalizadasBruto - v.personalizadasDesconto;
  const recebido = soma(v.receita);
  const fimObra = r.obra.mesFim;
  const recebidoAteEntrega = v.receita.slice(0, fimObra).reduce((a, b) => a + b, 0);
  const tabelaTotal = soma(v.linhas.map((l) => l.vgvTabela));

  const conf: ItemConferencia[] = [
    { rotulo: 'VGV à venda', valor: moeda(aVenda), nota: 'após permuta e descontos' },
    {
      rotulo: 'Vendido no estudo',
      valor: pct(v.fracaoVendida, 1),
      nota: 'das linhas de venda, já sem distratos',
      estado: Math.abs(v.fracaoVendida - 1) < 1e-4 ? 'ok' : 'alerta',
    },
    { rotulo: 'Recebido no estudo', valor: moeda(recebido), nota: 'entra no fluxo de caixa' },
    { rotulo: 'Recebido até a entrega', valor: pct(recebido ? recebidoAteEntrega / recebido : 0, 1), nota: `até ${rotuloMes(e.mesBase, fimObra)}; o resto é repasse e saldo` },
    { rotulo: 'Unidades sem linha de venda', valor: inteiro(semDestino), nota: semDestino ? 'viram estoque, nunca entram no caixa' : 'todas as unidades têm destino', estado: semDestino ? 'alerta' : 'ok' },
  ];
  if (excedentes) conf.push({ rotulo: 'Unidades vendidas a mais', valor: inteiro(excedentes), nota: 'linhas pedem mais unidades que o mix tem', estado: 'alerta' });

  const novaLinha = (): LinhaVenda => ({
    id: novoId('linha'),
    nome: 'Nova linha de venda',
    unidades: [],
    desconto: 0,
    plano: planoPadrao(),
    velocidade: { vendasPct: {}, distratosPct: {} },
  });

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <ComoFunciona>
        <p>
          Uma <b>linha de venda</b> reúne unidades vendidas do mesmo jeito: mesmo desconto, mesmo <b>plano de pagamento</b> (entrada, parcelas, balões e
          repasse) e mesma <b>velocidade</b> (quanto se vende em cada mês). A mesma tipologia pode estar em várias linhas, com condições diferentes.
        </p>
        <p>
          Cada mês de venda é recebido conforme o plano: a entrada no mês da venda, as parcelas nos meses seguintes e o <b>repasse</b> (o saldo, em geral pago
          pelo financiamento do comprador) depois da entrega da obra. É daqui que sai toda a receita do fluxo de caixa.
        </p>
        <p>
          Unidades dadas em permuta pelo terreno não são vendidas: o valor delas sai do VGV antes de receita, comissão e impostos. Toda unidade restante precisa
          estar em alguma linha; a que ficar sem linha vira estoque e não entra no caixa.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="De onde parte a venda" subtitulo="Do VGV do produto ao valor que de fato é vendido nas linhas.">
        <div className="equacao">
          <div>
            <small>VGV do produto</small>
            <b>{moeda(r.mix.vgvBruto)}</b>
            <span>{inteiro(r.mix.unidades)} unidades</span>
          </div>
          <i>−</i>
          <div>
            <small>Permuta do terreno</small>
            <b>{moeda(r.mix.vgvPermuta)}</b>
            <span>{unidPermuta ? `${inteiro(unidPermuta)} unidade${unidPermuta > 1 ? 's' : ''}` : 'por valor'}</span>
          </div>
          <i>−</i>
          <div>
            <small>Descontos</small>
            <b>{moeda(descontos)}</b>
            <span>{pct(r.mix.vgvBruto ? descontos / r.mix.vgvBruto : 0, 1)} do VGV</span>
          </div>
          <i>=</i>
          <div className="resultado">
            <small>VGV à venda</small>
            <b>{moeda(aVenda)}</b>
            <span>
              {inteiro(unidLinhas)} em linhas{unidEspeciais ? ` · ${inteiro(unidEspeciais)} especiais` : ''}
            </span>
          </div>
        </div>
        {semDestino > 0 && <p className="alerta-v2">{inteiro(semDestino)} unidade(s) do produto não estão em nenhuma linha de venda e ficam como estoque.</p>}
      </Bloco>

      <Bloco
        n={2}
        titulo="Linhas de venda"
        subtitulo="Clique numa linha para ver e editar o plano de pagamento e a velocidade."
        acoes={
          <button
            className="botao-v2"
            onClick={() => {
              set((d) => void d.vendas.linhas.push(novaLinha()));
              setAberta(e.vendas.linhas.length);
            }}
          >
            + linha de venda
          </button>
        }
      >
        <div className="rolagem-h">
          <table className="tabela-v2 linhas-v2">
            <thead>
              <tr>
                <th>Linha</th>
                <th className="dir">Unid.</th>
                <th className="dir">
                  Preço de tabela <Ajuda>Unidades × área × R$/m² da tipologia, como no produto.</Ajuda>
                </th>
                <th className="dir">Desconto</th>
                <th className="dir">
                  Permuta <Ajuda>Parte da permuta por valor (% do VGV ou área) rateada nesta linha, proporcional ao preço.</Ajuda>
                </th>
                <th className="dir">À venda</th>
                <th>Período de vendas</th>
                <th className="dir">Vendido</th>
              </tr>
            </thead>
            <tbody>
              {e.vendas.linhas.map((l, i) => {
                const rl = v.linhas[i];
                const pl = typeof l.plano === 'string' ? planos[l.plano] : l.plano;
                const vel = typeof l.velocidade === 'string' ? velocidades[l.velocidade] : l.velocidade;
                const qtd = l.unidades === 'RESTANTE' ? 'restantes' : inteiro(l.unidades.reduce((a, u) => a + u.quantidade, 0));
                return (
                  <Fragment key={l.id}>
                    <tr className={`clicavel ${aberta === i ? 'aberta' : ''}`} onClick={() => setAberta(aberta === i ? null : i)}>
                      <td className="nome">
                        <span className="seta">{aberta === i ? '▾' : '▸'}</span> {l.nome}
                        <span className="plano-txt">
                          {typeof l.plano === 'string' && <span className="tag">{l.plano}</span>}
                          {pl ? planoEmPalavras(pl) : '?'}
                        </span>
                      </td>
                      <td className="dir">{qtd}</td>
                      <td className="dir">{rl ? moeda(rl.vgvTabela) : ''}</td>
                      <td className="dir">{rl && n(rl.desconto) ? `−${moeda(rl.desconto)}` : '—'}</td>
                      <td className="dir">{rl && n(rl.permutaRateada) ? `−${moeda(rl.permutaRateada)}` : '—'}</td>
                      <td className="dir forte">{rl ? moeda(rl.vgvAVenda) : ''}</td>
                      <td className="cinza">{periodoDeVendas(vel, e.mesBase)}</td>
                      <td className={`dir ${rl && Math.abs(rl.fracaoVendida - 1) > 1e-4 ? 'alerta' : ''}`}>{rl ? pct(rl.fracaoVendida, 0) : ''}</td>
                    </tr>
                    {aberta === i && (
                      <tr className="editor">
                        <td colSpan={8}>
                          <div className="editor-cab">
                            <b>Editar “{l.nome}”</b>
                            <button
                              className="link-v2 perigo"
                              onClick={() => {
                                if (confirm(`Remover a linha "${l.nome}"?`)) {
                                  set((d) => void d.vendas.linhas.splice(i, 1));
                                  setAberta(null);
                                }
                              }}
                            >
                              remover linha
                            </button>
                          </div>
                          <EditorLinha l={l} setL={(nl) => set((d) => void (d.vendas.linhas[i] = nl))} rl={rl} e={e} planos={planos} velocidades={velocidades} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total das linhas</td>
                <td className="dir">{inteiro(unidLinhas)}</td>
                <td className="dir">{moeda(tabelaTotal)}</td>
                <td className="dir">{v.descontoLinhas ? `−${moeda(v.descontoLinhas)}` : '—'}</td>
                <td className="dir">{r.mix.permutaPorValor ? `−${moeda(r.mix.permutaPorValor)}` : '—'}</td>
                <td className="dir">{moeda(v.vgvPadrao)}</td>
                <td></td>
                <td className="dir">{pct(v.fracaoVendida, 0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Bloco>

      <Bloco
        n={3}
        titulo="Quando o dinheiro das vendas entra"
        subtitulo="Recebimento por ano, separado pela parte do plano de pagamento. Passe o mouse sobre um ano para ver os valores."
        rodape="Valores recebidos no ano. O repasse depende da entrega da obra: atrasar a obra empurra essa parte do caixa para a frente."
      >
        <GraficoRecebimento r={r} e={e} />
        <table className="tabela-v2 compacta-v2">
          <thead>
            <tr>
              <th>Parte do plano</th>
              <th className="dir">Valor recebido</th>
              <th className="dir">% do total</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Entrada', soma(v.sinal)],
                ['Parcelas e balões', soma(v.mensais) + soma(v.trimestrais) + soma(v.semestrais) + soma(v.anuais) + soma(v.baloes)],
                ['Repasse', soma(v.repasse)],
              ] as [string, number][]
            ).map(([nome, val]) => (
              <tr key={nome}>
                <td>{nome}</td>
                <td className="dir">{moeda(val)}</td>
                <td className="dir">{pct(recebido ? val / recebido : 0, 1)}</td>
              </tr>
            ))}
            {Math.abs(recebido - soma(v.sinal) - soma(v.mensais) - soma(v.trimestrais) - soma(v.semestrais) - soma(v.anuais) - soma(v.baloes) - soma(v.repasse)) > 1 && (
              <tr>
                <td>
                  Ajustes <Ajuda>Vendas personalizadas e distratos, que não seguem o plano das linhas.</Ajuda>
                </td>
                <td className="dir">
                  {moeda(recebido - soma(v.sinal) - soma(v.mensais) - soma(v.trimestrais) - soma(v.semestrais) - soma(v.anuais) - soma(v.baloes) - soma(v.repasse))}
                </td>
                <td></td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td>Recebido no estudo</td>
              <td className="dir">{moeda(recebido)}</td>
              <td className="dir">100%</td>
            </tr>
          </tfoot>
        </table>
      </Bloco>

      <details className="bloco ferramentas">
        <summary>
          <span className="bloco-n">4</span>Planos e velocidades salvos, vendas especiais e distrato
          <small>catálogos reutilizáveis e casos fora das linhas</small>
        </summary>
        <VendasExtras e={e} set={set} r={r} />
      </details>

      <Conferencia itens={conf} />
    </>
  );
}
