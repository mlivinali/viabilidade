import { describe, expect, it } from 'vitest';
import v2 from './fixtures/planilha-exemplo.estudo.json';
import { calcular } from '../src/motor/calcular';
import type { Estudo, PlanoPagamento } from '../src/motor/tipos';
import { soma } from '../src/motor/vetor';

const base = () => structuredClone(v2) as unknown as Estudo;
const plano = (e: Estudo) => e.vendas.linhas[0].plano as PlanoPagamento;
const fecha = (e: Estudo) => {
  const r = calcular(e);
  expect(r.fluxo.exposicaoTotalAcum[r.fluxo.meses - 1]).toBeCloseTo(r.dre.lucroLiquido, 2);
  return r;
};

describe('comissões', () => {
  it('comissão do plano na venda: % do vendido no mês da venda', () => {
    const e = base();
    e.despesas.comissaoPct = 0;
    plano(e).comissao = { pct: 0.04, forma: 'VENDA' };
    const r = fecha(e);
    const linha = r.vendas.linhas[0];
    expect(r.fluxo.comissao[10]).toBeCloseTo(0.04 * linha.vendasLiquidas[10], 2);
    expect(r.dre.comissao).toBeCloseTo(0.04 * linha.vgvAVenda, 2); // tudo vendido
  });

  it('comissão do plano no recebimento acompanha a receita da linha', () => {
    const e = base();
    e.despesas.comissaoPct = 0;
    plano(e).comissao = { pct: 0.04, forma: 'RECEBIMENTO' };
    const r = fecha(e);
    const linha = r.vendas.linhas[0];
    r.fluxo.comissao.forEach((c, i) => expect(c).toBeCloseTo(0.04 * linha.receita[i], 6));
  });

  it('extras VSO, INTEGRAL, PARCIAL e LIVRE', () => {
    const e = base();
    e.despesas.comissaoPct = 0;
    e.despesas.comissoesExtras = [
      { nome: 'Prêmio VSO', forma: 'VSO', pct: 0.01 },
      { nome: 'Gerente', forma: 'INTEGRAL', pct: 0.005, deslocamentoMeses: 2 },
      { nome: 'Imobiliária', forma: 'PARCIAL', pct: 0.02 },
      { nome: 'Bônus lançamento', forma: 'LIVRE', lancamentos: { 12: 50_000 } },
    ];
    const r = fecha(e);
    const o = r.dre.comissao;
    const vendido = soma(r.vendas.vendasLiquidas) + soma(r.vendas.personalizadas);
    expect(o).toBeCloseTo(0.01 * vendido + 0.005 * vendido + 0.02 * soma(r.fluxo.receita) + 50_000, 2);
    // INTEGRAL: vendas do mês 11 pagas no mês 13
    const vendasMes11 = r.vendas.vendasLiquidas[10] + r.vendas.personalizadas[10];
    const vendasMes13 = r.vendas.vendasLiquidas[12] + r.vendas.personalizadas[12];
    expect(r.fluxo.comissao[12]).toBeCloseTo(0.01 * vendasMes13 + 0.005 * vendasMes11 + 0.02 * r.fluxo.receita[12], 2);
  });
});

describe('taxa de incorporação', () => {
  it('PCT_RECEITA paga o total na proporção do recebimento', () => {
    const e = base();
    e.despesas.taxaIncorporacao.forma = 'PCT_RECEITA';
    const r = fecha(e);
    expect(r.dre.taxaIncorporacao).toBeCloseTo(0.025 * 38_032_350, 2);
    const i = r.fluxo.receita.findIndex((x) => x > 0);
    expect(r.fluxo.taxaIncorporacao[i] / r.fluxo.receita[i]).toBeCloseTo(r.dre.taxaIncorporacao / soma(r.fluxo.receita), 12);
  });

  it('VERBAS: cronograma próprio e saldo remanescente rateado; DRE = caixa = total previsto', () => {
    const e = base();
    e.despesas.taxaIncorporacao.forma = 'VERBAS';
    e.despesas.taxaIncorporacao.verbas = [
      { nome: 'Advogado', valor: 250_000, mesInicio: 2, nParcelas: 5 },
      { nome: 'Pró-labore', valor: 250_000, mesInicio: 10, nParcelas: 10 },
    ];
    const r = fecha(e);
    expect(r.dre.taxaIncorporacao).toBeCloseTo(0.025 * 38_032_350, 2);
    expect(r.fluxo.taxaIncorporacao[1]).toBeCloseTo(50_000, 2); // mês 2: só a verba (rateio começa no mês 4)
  });

  it('verbas acima do previsto geram ressalva impeditiva (caso observado no sistema da mentora)', () => {
    const e = base();
    e.despesas.taxaIncorporacao.forma = 'VERBAS';
    e.despesas.taxaIncorporacao.verbas = [{ nome: 'Tudo', valor: 2_000_000, mesInicio: 4, nParcelas: 10 }];
    const r = fecha(e);
    expect(r.ressalvas.some((x) => x.codigo === 'TAXA_INCORP_ESTOURO')).toBe(true);
    expect(r.dre.taxaIncorporacao).toBeCloseTo(2_000_000, 2);
  });
});
