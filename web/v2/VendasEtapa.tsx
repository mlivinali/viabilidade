import { Fragment, useState } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import type { Estudo, LinhaVenda, PlanoPagamento, Velocidade } from '../../src/motor/tipos';
import { soma } from '../../src/motor/vetor';
import { novoId } from '../entrada/comum';
import { planoPadrao } from '../entrada/Vendas';
import { EditorLinhaV2, VendasExtrasV2 } from './EditorVendas';
import { inteiro, moeda, pct, rotuloMes } from '../formato';
import { NumInput } from '../ui';
import { ETAPAS } from './etapas';
import { familia } from './VisaoGeral';
import { Ajuda, Bloco, CabecalhoEtapa, ComoFunciona, Conferencia, RessalvasDaEtapa, type ItemConferencia } from './moldura';
import { confirmar, pedirTexto } from './dialogo';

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
  return a === b ? rotuloMes(mesBase, a) : `${rotuloMes(mesBase, a)}–${rotuloMes(mesBase, b)} · ${b - a + 1}m`;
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

/** Ritmo de vendas: % acumulado do VGV à venda já vendido, mês a mês. */
function GraficoRitmo({ r, e }: { r: Resultado; e: Estudo }) {
  const [hover, setHover] = useState<number | null>(null);
  const vend = r.vendas.vendasLiquidas;
  const total = soma(vend) || 1;
  const acum: number[] = [];
  vend.reduce((a, x, k) => ((acum[k] = (a + x) / total), a + x), 0);
  const n = vend.length;
  const W = 960, H = 220, ml = 48, mr = 20, mt = 30, mb = 28;
  const larg = W - ml - mr;
  const x = (m: number) => ml + ((m - 1) / Math.max(1, n - 1)) * larg;
  const y = (v: number) => mt + (1 - v) * (H - mt - mb);
  const mesPct = (p: number) => acum.findIndex((v) => v >= p - 1e-9) + 1;
  const m50 = mesPct(0.5), m100 = mesPct(1);
  const fim = r.obra.mesFim;
  const ateEntrega = acum[Math.min(fim, n) - 1] ?? 0;
  const ticksX = Array.from({ length: n }, (_, i) => i + 1).filter((m) => m === 1 || (m - 1) % 12 === 0);
  return (
    <figure className="grafico-v2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Percentual vendido acumulado" onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} className={t === 0 ? 'eixo-zero' : 'grade-linha'} />
            <text x={ml - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {t * 100}%
            </text>
          </g>
        ))}
        {ticksX.map((m) => (
          <text key={m} x={x(m)} y={H - 8} textAnchor="middle" className="tick">
            {rotuloMes(e.mesBase, m)}
          </text>
        ))}
        {fim <= n && (
          <g>
            <line x1={x(fim)} x2={x(fim)} y1={mt - 6} y2={H - mb} className="marco" />
            <text x={x(fim) - 4} y={mt - 12} textAnchor="end" className="marco-rotulo">
              entrega · {pct(ateEntrega, 0)} vendido até aqui
            </text>
          </g>
        )}
        <polyline fill="none" stroke="var(--serie-terracota)" strokeWidth={2} strokeLinejoin="round" points={acum.map((v, i) => `${x(i + 1)},${y(v)}`).join(' ')} />
        {m50 > 0 && (
          <g>
            <circle cx={x(m50)} cy={y(acum[m50 - 1])} r={4.5} fill="var(--serie-terracota)" stroke="#fff" strokeWidth={2} />
            <text x={x(m50) + 8} y={y(acum[m50 - 1]) + 14} className="pior-rotulo">
              metade vendida em {rotuloMes(e.mesBase, m50)}
            </text>
          </g>
        )}
        {m100 > 0 && m100 !== m50 && (
          <g>
            <circle cx={x(m100)} cy={y(acum[m100 - 1])} r={4.5} fill="var(--serie-terracota)" stroke="#fff" strokeWidth={2} />
            <text x={x(m100) + 8} y={y(acum[m100 - 1]) + 16} className="pior-rotulo">
              tudo vendido em {rotuloMes(e.mesBase, m100)}
            </text>
          </g>
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={mt} y2={H - mb} className="cursor" />}
        {acum.map((_, i) => (
          <rect key={i} x={x(i + 1) - larg / n / 2} width={larg / n} y={mt} height={H - mt - mb} fill="transparent" onMouseEnter={() => setHover(i + 1)} />
        ))}
      </svg>
      {hover !== null && (
        <div className="dica" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>
            Mês {hover} · {rotuloMes(e.mesBase, hover)}
          </b>
          <div>Vendido no mês: {moeda(vend[hover - 1])}</div>
          <div>Acumulado: {pct(acum[hover - 1], 1)}</div>
        </div>
      )}
    </figure>
  );
}

export function VendasEtapa({ e, set, r }: { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null }) {
  const [aberta, setAberta] = useState<number | null>(null);
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [descLote, setDescLote] = useState<number | undefined>(undefined);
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
  const temPermuta = r.mix.permutaPorValor > 0.5;
  const qtdLinha = (l: LinhaVenda) => (l.unidades === 'RESTANTE' ? 0 : l.unidades.reduce((a, u) => a + u.quantidade, 0));
  const familiaDaLinha = (l: LinhaVenda) => {
    const t = l.unidades === 'RESTANTE' ? undefined : e.mix.find((x) => x.id === (l.unidades as Exclude<LinhaVenda['unidades'], 'RESTANTE'>)[0]?.tipologiaId);
    return t ? familia(t.nome) : 'Outras';
  };
  const grupos: [string, number[]][] = [];
  e.vendas.linhas.forEach((l, k) => {
    const g = familiaDaLinha(l);
    const achado = grupos.find((x) => x[0] === g);
    if (achado) achado[1].push(k);
    else grupos.push([g, [k]]);
  });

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
  if (r.indexacao.ativa && r.indexacao.receitaExtra > 0.5)
    conf.push({ rotulo: 'Correção monetária', valor: moeda(r.indexacao.receitaExtra), nota: 'receita extra já incluída no recebido' });
  if (excedentes) conf.push({ rotulo: 'Unidades vendidas a mais', valor: inteiro(excedentes), nota: 'linhas pedem mais unidades que o mix tem', estado: 'alerta' });

  const novaLinha = (): LinhaVenda => ({
    id: novoId('linha'),
    nome: 'Nova linha de venda',
    unidades: [],
    desconto: 0,
    plano: planoPadrao(),
    velocidade: { vendasPct: {}, distratosPct: {} },
  });

  const umaPorTipologia = async () => {
    const ok = await confirmar('Criar uma linha de venda por tipologia?', {
      texto: `As ${e.vendas.linhas.length} linhas atuais serão substituídas por ${e.mix.length}, uma para cada tipologia, com as unidades que sobram depois da permuta e das vendas personalizadas. Todas começam com o plano e a velocidade da primeira linha atual. Dá para desfazer com Ctrl+Z.`,
      confirmar: 'Criar linhas',
    });
    if (!ok) return;
    set((d) => {
      const modelo = d.vendas.linhas[0];
      d.vendas.linhas = d.mix
        .map((t): LinhaVenda => {
          const pers = d.vendas.personalizadas.filter((x) => x.tipologiaId === t.id).reduce((a, x) => a + x.quantidade, 0);
          const q = t.quantidade - (r.mix.unidadesPermutadas[t.id] ?? 0) - pers;
          return {
            id: novoId('linha'),
            nome: t.nome,
            unidades: q > 0 ? [{ tipologiaId: t.id, quantidade: q }] : [],
            desconto: modelo?.desconto ?? 0,
            plano: modelo ? structuredClone(modelo.plano) : planoPadrao(),
            velocidade: modelo ? structuredClone(modelo.velocidade) : { vendasPct: {}, distratosPct: {} },
          };
        })
        .filter((l) => l.unidades !== 'RESTANTE' && l.unidades.length > 0);
    });
    setSel(new Set());
    setAberta(null);
  };
  const aplicarLote = (f: (l: LinhaVenda, d: Estudo) => void) =>
    set((d) => {
      for (const k of sel) if (d.vendas.linhas[k]) f(d.vendas.linhas[k], d);
    });
  const alternar = (k: number) =>
    setSel((x) => {
      const n = new Set(x);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="vendas" />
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
          A linha de cada tipologia mostra o plano em palavras. Linhas com o mesmo tipo de produto aparecem agrupadas, com subtotal. Unidades dadas em permuta pelo terreno não são vendidas: o valor delas sai do VGV antes de receita, comissão e impostos. Toda unidade restante precisa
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
          <>
            <button className="botao leve" title="Substitui as linhas atuais por uma linha para cada tipologia do produto" onClick={() => void umaPorTipologia()}>
              uma linha por tipologia
            </button>
            <button
              className="botao-v2"
              onClick={() => {
                set((d) => void d.vendas.linhas.push(novaLinha()));
                setAberta(e.vendas.linhas.length);
              }}
            >
              + linha de venda
            </button>
          </>
        }
      >
        {sel.size > 0 && (
          <div className="lote">
            <b>
              {sel.size} {sel.size === 1 ? 'linha selecionada' : 'linhas selecionadas'}:
            </b>
            <select
              value=""
              onChange={(ev) => {
                const v = ev.target.value;
                if (!v) return;
                aplicarLote((l, d) => {
                  if (v.startsWith('s:')) l.plano = v.slice(2);
                  else l.plano = structuredClone(d.vendas.linhas[Number(v.slice(2))].plano);
                });
              }}
            >
              <option value="">usar o plano…</option>
              {Object.keys(planos).map((k) => (
                <option key={k} value={`s:${k}`}>
                  salvo: {k}
                </option>
              ))}
              {e.vendas.linhas.map((l, k) => (
                <option key={l.id} value={`l:${k}`}>
                  igual ao da linha: {l.nome}
                </option>
              ))}
            </select>
            <select
              value=""
              onChange={(ev) => {
                const v = ev.target.value;
                if (!v) return;
                aplicarLote((l, d) => {
                  if (v.startsWith('s:')) l.velocidade = v.slice(2);
                  else l.velocidade = structuredClone(d.vendas.linhas[Number(v.slice(2))].velocidade);
                });
              }}
            >
              <option value="">usar a velocidade…</option>
              {Object.keys(velocidades).map((k) => (
                <option key={k} value={`s:${k}`}>
                  salva: {k}
                </option>
              ))}
              {e.vendas.linhas.map((l, k) => (
                <option key={l.id} value={`l:${k}`}>
                  igual à da linha: {l.nome}
                </option>
              ))}
            </select>
            <span>desconto</span>
            <NumInput valor={descLote} escala={100} largura={56} vazioPermitido onChange={setDescLote} />
            <span>%</span>
            <button className="botao leve" disabled={descLote === undefined} onClick={() => aplicarLote((l) => void (l.desconto = descLote ?? 0))}>
              aplicar desconto
            </button>
            <button
              className="link-v2 perigo"
              onClick={() =>
                void confirmar(`Remover ${sel.size} linha(s) de venda?`, { confirmar: 'Remover', perigo: true, texto: 'Dá para desfazer com Ctrl+Z.' }).then((ok) => {
                  if (!ok) return;
                  set((d) => void (d.vendas.linhas = d.vendas.linhas.filter((_, k) => !sel.has(k))));
                  setSel(new Set());
                  setAberta(null);
                })
              }
            >
              remover
            </button>
            <button className="link-v2" onClick={() => setSel(new Set())}>
              limpar seleção
            </button>
          </div>
        )}
        <div className="rolagem-h">
          <table className="tabela-v2 linhas-v2">
            <thead>
              <tr>
                <th className="sel">
                  <input
                    type="checkbox"
                    title="Selecionar todas"
                    checked={sel.size > 0 && sel.size === e.vendas.linhas.length}
                    onChange={(ev) => setSel(ev.target.checked ? new Set(e.vendas.linhas.map((_, k) => k)) : new Set())}
                  />
                </th>
                <th>Linha · plano de pagamento</th>
                <th className="dir">Unid.</th>
                <th className="dir">
                  Preço/unid. <Ajuda>Preço de tabela de uma unidade: área privativa × R$/m² da tipologia.</Ajuda>
                </th>
                <th className="dir">Preço de tabela</th>
                <th className="dir">Desconto</th>
                {temPermuta && <th className="dir">
                  Permuta <Ajuda>Parte da permuta por valor (% do VGV ou área) rateada nesta linha, proporcional ao preço. Permuta por unidades não aparece aqui: as unidades já saíram do produto.</Ajuda>
                </th>}
                <th className="dir">À venda</th>
                <th>
                  Vendas <Ajuda>Do primeiro ao último mês com venda, pela velocidade da linha.</Ajuda>
                </th>
                <th className="dir">
                  Vendido <Ajuda>Quanto da linha é vendido dentro do estudo, já sem distratos. Precisa fechar 100%; o que faltar vira estoque.</Ajuda>
                </th>
              </tr>
            </thead>
            <tbody>
              {grupos.map(([g, idxs]) => {
                const fechado = fechados.has(g);
                const sub = (f: (rl: (typeof v.linhas)[number]) => number) => idxs.reduce((a, k) => a + (v.linhas[k] ? f(v.linhas[k]) : 0), 0);
                const unidG = idxs.reduce((a, k) => a + qtdLinha(e.vendas.linhas[k]), 0);
                return (
                  <Fragment key={g}>
                    {idxs.length > 1 && (
                      <tr
                        className="grupo-linha"
                        onClick={() =>
                          setFechados((f) => {
                            const nf = new Set(f);
                            if (nf.has(g)) nf.delete(g);
                            else nf.add(g);
                            return nf;
                          })
                        }
                      >
                        <td className="sel" />
                        <td>
                          {fechado ? '▸' : '▾'} {g} <span className="composicao-grupo">· {idxs.length} linhas</span>
                        </td>
                        <td className="dir">{inteiro(unidG)}</td>
                        <td></td>
                        <td className="dir">{moeda(sub((x) => x.vgvTabela))}</td>
                        <td className="dir">{n(sub((x) => x.desconto)) ? `−${moeda(sub((x) => x.desconto))}` : '—'}</td>
                        {temPermuta && <td className="dir">{n(sub((x) => x.permutaRateada)) ? `−${moeda(sub((x) => x.permutaRateada))}` : '—'}</td>}
                        <td className="dir">{moeda(sub((x) => x.vgvAVenda))}</td>
                        <td></td>
                        <td></td>
                      </tr>
                    )}
                    {!fechado &&
                      idxs.map((i) => {
                        const l = e.vendas.linhas[i];
                        const rl = v.linhas[i];
                        const pl = typeof l.plano === 'string' ? planos[l.plano] : l.plano;
                        const vel = typeof l.velocidade === 'string' ? velocidades[l.velocidade] : l.velocidade;
                        const q = qtdLinha(l);
                        return (
                          <Fragment key={l.id}>
                            <tr className={`clicavel ${idxs.length > 1 ? 'filha' : ''} ${aberta === i ? 'aberta' : ''}`} onClick={() => setAberta(aberta === i ? null : i)}>
                              <td className="sel" onClick={(ev) => ev.stopPropagation()}>
                                <input type="checkbox" checked={sel.has(i)} onChange={() => alternar(i)} />
                              </td>
                              <td className="nome">
                                <span className="seta">{aberta === i ? '▾' : '▸'}</span> {l.nome}
                                <span className="plano-txt">
                                  {typeof l.plano === 'string' && <span className="tag">{l.plano}</span>}
                                  {pl ? planoEmPalavras(pl) : '?'}
                                  {rl && pl && planoEmPalavras(pl).includes('repasse') ? ` (começa em ${rotuloMes(e.mesBase, rl.mesRepasse)})` : ''}
                                </span>
                              </td>
                              <td className="dir">{l.unidades === 'RESTANTE' ? 'restantes' : inteiro(q)}</td>
                              <td className="dir">{rl && q ? moeda(rl.vgvTabela / q) : '—'}</td>
                              <td className="dir">{rl ? moeda(rl.vgvTabela) : ''}</td>
                              <td className="dir">{rl && n(rl.desconto) ? `−${moeda(rl.desconto)}` : '—'}</td>
                              {temPermuta && <td className="dir">{rl && n(rl.permutaRateada) ? `−${moeda(rl.permutaRateada)}` : '—'}</td>}
                              <td className="dir forte">{rl ? moeda(rl.vgvAVenda) : ''}</td>
                              <td className="cinza">{periodoDeVendas(vel, e.mesBase)}</td>
                              <td className={`dir ${rl && Math.abs(rl.fracaoVendida - 1) > 1e-4 ? 'alerta' : ''}`}>{rl ? pct(rl.fracaoVendida, 0) : ''}</td>
                            </tr>
                            {aberta === i && (
                              <tr className="editor">
                                <td colSpan={temPermuta ? 10 : 9}>
                                  <div className="editor-cab">
                                    <b>Editar “{l.nome}”</b>
                                    <button
                                      className="link-v2 perigo"
                                      onClick={() => {
                                        void confirmar(`Remover a linha "${l.nome}"?`, { confirmar: 'Remover', perigo: true, texto: 'Dá para desfazer com Ctrl+Z.' }).then((ok) => {
                                          if (!ok) return;
                                          set((d) => void d.vendas.linhas.splice(i, 1));
                                          setAberta(null);
                                        });
                                      }}
                                    >
                                      remover linha
                                    </button>
                                  </div>
                                  <EditorLinhaV2 l={l} setL={(nl) => set((d) => void (d.vendas.linhas[i] = nl))} rl={rl} e={e} mesFimObra={fimObra} />
                                  <div className="salvar-catalogo">
                                    {typeof l.plano !== 'string' && (
                                      <button
                                        className="link-v2"
                                        onClick={async () => {
                                          const nome = await pedirTexto({ titulo: 'Salvar este plano', rotulo: 'Nome do plano', dica: 'Ex.: 30/70', confirmar: 'Salvar' });
                                          if (nome)
                                            set((d) => {
                                              ((d.catalogos ??= {}).planos ??= {})[nome] = structuredClone(d.vendas.linhas[i].plano as PlanoPagamento);
                                              d.vendas.linhas[i].plano = nome;
                                            });
                                        }}
                                      >
                                        salvar este plano para usar em outras linhas
                                      </button>
                                    )}
                                    {typeof l.velocidade !== 'string' && (
                                      <button
                                        className="link-v2"
                                        onClick={async () => {
                                          const nome = await pedirTexto({ titulo: 'Salvar esta velocidade', rotulo: 'Nome da velocidade', dica: 'Ex.: lançamento em 12 meses', confirmar: 'Salvar' });
                                          if (nome)
                                            set((d) => {
                                              ((d.catalogos ??= {}).velocidades ??= {})[nome] = structuredClone(d.vendas.linhas[i].velocidade as Velocidade);
                                              d.vendas.linhas[i].velocidade = nome;
                                            });
                                        }}
                                      >
                                        salvar esta velocidade para usar em outras linhas
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td>Total das linhas</td>
                <td className="dir">{inteiro(unidLinhas)}</td>
                <td></td>
                <td className="dir">{moeda(tabelaTotal)}</td>
                <td className="dir">{v.descontoLinhas ? `−${moeda(v.descontoLinhas)}` : '—'}</td>
                {temPermuta && <td className="dir">{`−${moeda(r.mix.permutaPorValor)}`}</td>}
                <td className="dir">{moeda(v.vgvPadrao)}</td>
                <td></td>
                <td className="dir">{pct(v.fracaoVendida, 0)}</td>
              </tr>
              <tr className="realizado">
                <td colSpan={temPermuta ? 7 : 6}>
                  Vendas realizadas no estudo <Ajuda>Soma do que a velocidade de cada linha efetivamente vende, já sem distratos. É a base da comissão e dos impostos sobre a venda.</Ajuda>
                </td>
                <td className="dir">{moeda(soma(v.vendasLiquidas))}</td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Bloco>

      <Bloco
        n={3}
        titulo="Ritmo de vendas"
        subtitulo="Quanto do VGV à venda já foi vendido, mês a mês. Vem da velocidade de cada linha."
        rodape="Vender cedo antecipa a entrada e as parcelas; o que fica para depois da entrega depende mais do repasse."
      >
        <GraficoRitmo r={r} e={e} />
      </Bloco>

      <Bloco
        n={4}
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
          <span className="bloco-n">5</span>Planos e velocidades salvos, vendas personalizadas, distratos e inadimplência
          <small>catálogos reutilizáveis e casos fora das linhas</small>
        </summary>
        <VendasExtrasV2 e={e} set={set} mesFimObra={fimObra} planoEmPalavras={planoEmPalavras} />
      </details>

      <Conferencia itens={conf} />
    </>
  );
}
