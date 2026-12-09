import type { Estudo } from './tipos';
import { lancar, zeros, type Vetor } from './vetor';

// ---------------------------------------------------------------- mix e VGV

export interface ResultadoMix {
  unidades: number;
  areaPrivativa: number;
  vgvBruto: number;
  vgvPermuta: number;
  vgvLiquido: number;
  precoMedioM2: number;
  ticketPorTipologia: Record<string, number>;
}

export function calcularMix(e: Estudo): ResultadoMix {
  let unidades = 0;
  let areaPrivativa = 0;
  let vgvBruto = 0;
  const ticketPorTipologia: Record<string, number> = {};
  for (const t of e.mix) {
    const ticket = t.areaPrivativa * t.precoM2;
    ticketPorTipologia[t.id] = ticket;
    unidades += t.quantidade;
    areaPrivativa += t.quantidade * t.areaPrivativa;
    vgvBruto += t.quantidade * ticket;
  }
  const temPermuta = e.terreno.aquisicao !== 'COMPRA';
  const vgvPermuta = temPermuta ? e.terreno.permutaPctVgv * vgvBruto : 0;
  return {
    unidades,
    areaPrivativa,
    vgvBruto,
    vgvPermuta,
    vgvLiquido: vgvBruto - vgvPermuta,
    precoMedioM2: areaPrivativa > 0 ? vgvBruto / areaPrivativa : 0,
    ticketPorTipologia,
  };
}

// ---------------------------------------------------------------- terreno

export interface ResultadoTerreno {
  valorComercial: number;
  itbiRegistro: number;
  outorga: number;
  comissaoTerreno: number;
  comissaoPermuta: number;
  dinheiro: number;
  /** Total que sai do caixa (não inclui a permuta física, que reduz o VGV). */
  custoCaixa: number;
  fluxo: Vetor;
}

export function calcularTerreno(e: Estudo, mix: ResultadoMix, horizonte: number): ResultadoTerreno {
  const t = e.terreno;
  const valorComercial = t.area * t.valorM2;
  const itbiRegistro = t.area * t.valorM2Itbi * t.aliquotaItbiRegistro;
  const comissaoTerreno = valorComercial * t.comissaoTerrenoPct;
  const comissaoPermuta = t.aquisicao === 'COMPRA' ? 0 : mix.vgvPermuta * t.comissaoPermutaPct;
  const dinheiro =
    t.aquisicao === 'COMPRA' ? valorComercial : t.aquisicao === 'MISTA' ? t.valorDinheiroMista : 0;
  const custoCaixa = dinheiro + itbiRegistro + t.outorga + comissaoTerreno + comissaoPermuta;

  const fluxo = zeros(horizonte);
  const p = t.pagamento;
  const entrada = Math.min(p.valorEntrada ?? custoCaixa, custoCaixa);
  const saldo = custoCaixa - entrada;
  lancar(fluxo, p.mesEntrada, entrada);
  if (saldo > 0) {
    if (p.nParcelas < 1) throw new Error('Terreno: saldo a parcelar sem número de parcelas.');
    for (let i = 0; i < p.nParcelas; i++) lancar(fluxo, p.mesPrimeiraParcela + i, saldo / p.nParcelas);
  }
  return { valorComercial, itbiRegistro, outorga: t.outorga, comissaoTerreno, comissaoPermuta, dinheiro, custoCaixa, fluxo };
}

// ---------------------------------------------------------------- obra

export interface ResultadoObra {
  areaTotal: number;
  areaEquivalente: number;
  custoBase: number;
  projetos: number;
  infra: number;
  verbas: number;
  custoTotal: number;
  custoM2Equivalente: number;
  custoM2Privativo: number;
  custoM2PrivativoComAdm: number;
  eficienciaLote: number;
  eficienciaProduto: number;
  mesFim: number;
  /** Fração do custo por mês (soma 1). */
  distribuicao: Vetor;
  fluxo: Vetor;
  taxaAdm: Vetor;
  manutencao: Vetor;
}

/** Fração acumulada da curva S no ponto x ∈ [0,1]. */
export const curvaS = (x: number, a: number): number =>
  x <= 0 ? 0 : x >= 1 ? 1 : x ** a / (x ** a + (1 - x) ** a);

export function pesosObra(prazo: number, d: Estudo['obra']['distribuicao']): number[] {
  if (prazo < 1) throw new Error('Obra: prazo deve ser de pelo menos 1 mês.');
  if (d.tipo === 'LINEAR') return new Array(prazo).fill(1 / prazo);
  if (d.tipo === 'CURVA_S')
    return Array.from({ length: prazo }, (_, i) => curvaS((i + 1) / prazo, d.expoente) - curvaS(i / prazo, d.expoente));
  if (d.pesos.length !== prazo) throw new Error(`Obra: distribuição manual tem ${d.pesos.length} pesos para ${prazo} meses.`);
  const total = d.pesos.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new Error('Obra: distribuição manual sem pesos positivos.');
  return d.pesos.map((p) => p / total);
}

export function calcularObra(e: Estudo, horizonte: number): ResultadoObra {
  const o = e.obra;
  const areaTotal = o.areas.reduce((a, x) => a + x.area, 0);
  const areaEquivalente = o.areas.reduce((a, x) => a + x.area * x.coeficiente, 0);
  const custoBase = o.custoM2Equivalente * areaEquivalente;
  const projetos = o.projetosM2AreaTotal * areaTotal;
  const infra = o.infraM2Terreno * e.terreno.area;
  const verbas = o.verbas.reduce((a, v) => a + v.valor, 0);
  const custoTotal = custoBase + projetos + infra + verbas;
  const mesFim = o.mesInicio + o.prazoMeses - 1;

  const distribuicao = zeros(horizonte);
  pesosObra(o.prazoMeses, o.distribuicao).forEach((p, i) => lancar(distribuicao, o.mesInicio + i, p));
  const fluxo = distribuicao.map((p) => p * custoTotal);
  const taxaAdm = fluxo.map((x) => x * o.taxaAdmPctObra);
  const manutencao = zeros(horizonte);
  lancar(manutencao, mesFim + o.manutencaoMesesAposFim, o.manutencaoPctObra * custoTotal);

  return {
    areaTotal,
    areaEquivalente,
    custoBase,
    projetos,
    infra,
    verbas,
    custoTotal,
    custoM2Equivalente: areaEquivalente > 0 ? custoTotal / areaEquivalente : 0,
    custoM2Privativo: o.areaPrivativa > 0 ? custoTotal / o.areaPrivativa : 0,
    custoM2PrivativoComAdm: o.areaPrivativa > 0 ? (custoTotal * (1 + o.taxaAdmPctObra)) / o.areaPrivativa : 0,
    eficienciaLote: areaTotal > 0 ? o.areaPrivativa / areaTotal : 0,
    eficienciaProduto: areaEquivalente > 0 ? o.areaPrivativa / areaEquivalente : 0,
    mesFim,
    distribuicao,
    fluxo,
    taxaAdm,
    manutencao,
  };
}
