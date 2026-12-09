import type { Estudo, PlanoPagamento } from './tipos';
import type { ResultadoMix } from './produto';
import { deMapa, lancar, soma, zeros, type Vetor } from './vetor';

export interface ComponentesRecebimento {
  sinal: Vetor;
  mensais: Vetor;
  semestrais: Vetor;
  anuais: Vetor;
  repasse: Vetor;
}

export interface ResultadoVendas extends ComponentesRecebimento {
  /** VGV das vendas padrão (VGV líquido menos o valor cheio das personalizadas). */
  vgvPadrao: number;
  personalizadasBruto: number;
  personalizadasDesconto: number;
  personalizadas: Vetor;
  /** Valor vendido líquido de distrato em cada mês (vendas padrão). */
  vendasLiquidas: Vetor;
  /** Valor distratado em cada mês (vendas padrão). */
  distratos: Vetor;
  /** Custo do distrato (despesa). */
  custoDistrato: Vetor;
  /** Receita recebida no mês, já líquida dos descontos das personalizadas. */
  receita: Vetor;
  primeiroMesVendas: number;
  mesRepasse: number;
  /** Fração do VGV padrão vendida (líquida de distrato) no horizonte. */
  fracaoVendida: number;
}

interface Contexto {
  plano: PlanoPagamento;
  mesFimObra: number;
  primeiroMesVendas: number;
  mesRepasse: number;
}

/** Número de parcelas periódicas (semestrais, anuais) de uma coorte vendida no mês k. */
export function contarIntermediarias(ctx: Contexto, k: number, periodo: number): number {
  const prazo =
    ctx.plano.contagemIntermediarias === 'LEGADO_PLANILHA'
      ? ctx.mesFimObra - ctx.primeiroMesVendas - k // fórmula original da planilha (erro P12)
      : ctx.mesFimObra - k;
  return prazo >= periodo ? Math.floor(prazo / periodo) : 0;
}

/** Distribui o valor de uma coorte vendida no mês k segundo o plano de pagamento. */
export function distribuirCoorte(ctx: Contexto, valor: number, k: number, out: ComponentesRecebimento): void {
  const p = ctx.plano;
  let naoAlocado = valor * (1 - p.sinalPct - p.mensaisPct - p.semestraisPct - p.anuaisPct);

  lancar(out.sinal, k, valor * p.sinalPct);

  const nMensais = ctx.mesFimObra - k;
  if (nMensais >= 1 && p.mensaisPct !== 0) {
    for (let j = 1; j <= nMensais; j++) lancar(out.mensais, k + j, (valor * p.mensaisPct) / nMensais);
  } else naoAlocado += valor * p.mensaisPct;

  for (const [pct, periodo, destino] of [
    [p.semestraisPct, 6, out.semestrais],
    [p.anuaisPct, 12, out.anuais],
  ] as const) {
    if (pct === 0) continue;
    const n = contarIntermediarias(ctx, k, periodo);
    if (n >= 1) for (let j = 1; j <= n; j++) lancar(destino, k + periodo * j, (valor * pct) / n);
    else naoAlocado += valor * pct;
  }

  // Repasse: tudo o que não foi alocado, no mês do repasse (ou no mês da venda, se vendida depois).
  lancar(out.repasse, Math.max(ctx.mesRepasse, k), naoAlocado);
}

export function calcularVendas(e: Estudo, mix: ResultadoMix, mesFimObra: number, horizonte: number): ResultadoVendas {
  const v = e.vendas;

  // Personalizadas: unidades específicas vendidas com desconto e recebimento próprio.
  let personalizadasBruto = 0;
  let personalizadasDesconto = 0;
  const personalizadas = zeros(horizonte);
  for (const p of v.personalizadas) {
    const ticket = mix.ticketPorTipologia[p.tipologiaId];
    if (ticket === undefined) throw new Error(`Venda personalizada: tipologia ${p.tipologiaId} não existe no mix.`);
    const bruto = ticket * p.quantidade;
    const liquido = bruto * (1 - p.desconto);
    personalizadasBruto += bruto;
    personalizadasDesconto += bruto - liquido;
    deMapa(p.recebimento, horizonte).forEach((f, i) => (personalizadas[i] += f * liquido));
  }

  const vgvPadrao = mix.vgvLiquido - personalizadasBruto;
  const vendasPct = deMapa(v.vendasPct, horizonte);
  const distratosPct = deMapa(v.distratosPct, horizonte);
  const primeiroMesVendas = vendasPct.findIndex((x) => x !== 0) + 1;
  const ctx: Contexto = {
    plano: v.plano,
    mesFimObra,
    primeiroMesVendas: primeiroMesVendas || 1,
    mesRepasse: mesFimObra + v.plano.repasseMesesAposObra,
  };

  const comp: ComponentesRecebimento = {
    sinal: zeros(horizonte),
    mensais: zeros(horizonte),
    semestrais: zeros(horizonte),
    anuais: zeros(horizonte),
    repasse: zeros(horizonte),
  };
  const vendasLiquidas = zeros(horizonte);
  const distratos = zeros(horizonte);
  for (let k = 1; k <= horizonte; k++) {
    const liquida = (vendasPct[k - 1] - distratosPct[k - 1]) * vgvPadrao;
    distratos[k - 1] = distratosPct[k - 1] * vgvPadrao;
    vendasLiquidas[k - 1] = liquida;
    if (liquida !== 0) distribuirCoorte(ctx, liquida, k, comp);
  }
  const custoDistrato = distratos.map((d) => d * v.custoDistratoPct);

  const receita = zeros(horizonte).map(
    (_, i) => comp.sinal[i] + comp.mensais[i] + comp.semestrais[i] + comp.anuais[i] + comp.repasse[i] + personalizadas[i],
  );

  return {
    ...comp,
    vgvPadrao,
    personalizadasBruto,
    personalizadasDesconto,
    personalizadas,
    vendasLiquidas,
    distratos,
    custoDistrato,
    receita,
    primeiroMesVendas: ctx.primeiroMesVendas,
    mesRepasse: ctx.mesRepasse,
    fracaoVendida: vgvPadrao > 0 ? soma(vendasLiquidas) / vgvPadrao : 0,
  };
}
