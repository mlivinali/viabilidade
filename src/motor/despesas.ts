import type { Estudo } from './tipos';
import type { ResultadoMix } from './produto';
import type { ResultadoVendas } from './vendas';
import { deMapa, lancar, soma, zeros, type Vetor } from './vetor';

export interface ResultadoDespesas {
  marketing: Vetor;
  marketingTotal: number;
  comissao: Vetor;
  comissaoPorOrigem: Record<string, number>;
  taxaIncorporacao: Vetor;
  taxaIncorporacaoTotal: number;
  /** Soma das verbas da taxa de incorporação acima do total previsto (0 se dentro do orçamento). */
  taxaIncorporacaoEstouro: number;
}

export function calcularDespesas(e: Estudo, mix: ResultadoMix, vendas: ResultadoVendas, H: number): ResultadoDespesas {
  const d = e.despesas;
  const base = (b: 'VGV_BRUTO' | 'VGV_LIQUIDO') => (b === 'VGV_BRUTO' ? mix.vgvBruto : mix.vgvLiquido);

  // marketing
  const marketingTotal = d.marketingPct * base(d.marketingBase);
  const marketing = deMapa(d.marketingDistribuicao, H).map((f) => f * marketingTotal);

  // comissões
  const comissao = zeros(H);
  const origem: Record<string, number> = {};
  const somarEm = (nome: string, v: Vetor) => {
    v.forEach((x, i) => (comissao[i] += x));
    origem[nome] = (origem[nome] ?? 0) + soma(v);
  };
  if (d.comissaoPct) somarEm('Comissão geral (sobre recebimento)', vendas.receitaBase.map((r) => r * d.comissaoPct));
  for (const l of vendas.linhas) {
    const c = l.plano.comissao;
    if (!c || !c.pct) continue;
    const v = c.forma === 'VENDA' ? l.vendasComissionaveis.map((x) => x * c.pct) : l.receitaBase.map((x) => x * c.pct);
    somarEm(`Comissão do plano (${l.nome})`, v);
  }
  // vendas de cada mês para as extras: linhas (líquidas de distrato) + personalizadas no recebimento
  const vendasMes = vendas.vendasComissionaveis.map((x, i) => x + vendas.personalizadas[i]);
  for (const x of d.comissoesExtras ?? []) {
    const v = zeros(H);
    if (x.forma === 'VSO') vendasMes.forEach((s, i) => (v[i] = s * x.pct));
    else if (x.forma === 'PARCIAL') vendas.receitaBase.forEach((r, i) => (v[i] = r * x.pct));
    else if (x.forma === 'INTEGRAL') vendasMes.forEach((s, i) => lancar(v, i + 1 + x.deslocamentoMeses, s * x.pct));
    else if (x.forma === 'LIVRE') deMapa(x.lancamentos, H).forEach((r, i) => (v[i] = r));
    somarEm(x.nome, v);
  }

  // taxa de incorporação
  const ti = d.taxaIncorporacao;
  const total = ti.pct * base(ti.base);
  const taxaIncorporacao = zeros(H);
  const linear = (valor: number) => {
    const n = ti.mesFim - ti.mesInicio + 1;
    if (n < 1) throw new Error('Taxa de incorporação: mês final antes do inicial.');
    for (let m = ti.mesInicio; m <= ti.mesFim; m++) lancar(taxaIncorporacao, m, valor / n);
  };
  let estouro = 0;
  const forma = ti.forma ?? 'LINEAR';
  if (forma === 'LINEAR') linear(total);
  else if (forma === 'PCT_RECEITA') {
    const rt = soma(vendas.receita);
    vendas.receita.forEach((r, i) => (taxaIncorporacao[i] = rt > 0 ? (r * total) / rt : 0));
  } else {
    let comprometido = 0;
    for (const v of ti.verbas ?? []) {
      const n = Math.max(1, v.nParcelas);
      for (let j = 0; j < n; j++) lancar(taxaIncorporacao, v.mesInicio + j, v.valor / n);
      comprometido += v.valor;
    }
    if (comprometido <= total) linear(total - comprometido);
    else estouro = comprometido - total;
  }

  return {
    marketing,
    marketingTotal,
    comissao,
    comissaoPorOrigem: origem,
    taxaIncorporacao,
    taxaIncorporacaoTotal: total,
    taxaIncorporacaoEstouro: estouro,
  };
}
