/**
 * Golden test: o motor reproduz, mês a mês, o fluxo da planilha original (rv03) para o estudo-exemplo.
 *
 * Única divergência aceita e documentada:
 * - P13: a planilha lança "distrato" como despesa de caixa (venda líquida × % distrato) e não o leva à DRE.
 *   No motor, o distrato já reduz a venda; custo adicional só se `custoDistratoPct` for informado (aqui 0).
 *   Por isso o caixa do motor = caixa da planilha + distrato da planilha, e a DRE do motor = DRE da planilha.
 */
import { describe, expect, it } from 'vitest';
import estudoJson from './fixtures/planilha-exemplo.estudo.json';
import golden from './fixtures/planilha-exemplo.golden.json';
import { calcular } from '../src/motor/calcular';
import type { Estudo } from '../src/motor/tipos';
import { acumulado, somar, soma } from '../src/motor/vetor';

const estudo = estudoJson as unknown as Estudo;
const r = calcular(estudo);
const f = r.fluxo;
const H = 80;

const igualVetor = (nome: string, atual: number[], esperado: number[], tol = 0.01) => {
  expect(atual.length, `${nome}: horizonte`).toBe(H);
  atual.forEach((x, i) => expect(Math.abs(x - esperado[i]), `${nome}, mês ${i + 1}: ${x} vs ${esperado[i]}`).toBeLessThan(tol));
};

describe('estudo-exemplo da planilha', () => {
  it('mix e VGV', () => {
    expect(r.mix.unidades).toBe(34);
    expect(r.mix.areaPrivativa).toBeCloseTo(4094, 6);
    expect(r.mix.vgvBruto).toBeCloseTo(40_895_000, 2);
    expect(r.mix.vgvPermuta).toBeCloseTo(2_862_650, 2);
    expect(r.mix.vgvLiquido).toBeCloseTo(38_032_350, 2);
  });

  it('terreno', () => {
    expect(r.terreno.custoCaixa).toBeCloseTo(30_072.339, 2);
    igualVetor('lote', f.terreno, golden.lote);
  });

  it('obra, taxa adm e manutenção', () => {
    expect(r.obra.areaTotal).toBeCloseTo(5426, 6);
    expect(r.obra.areaEquivalente).toBeCloseTo(5070.85, 6);
    expect(r.obra.custoTotal).toBeCloseTo(21_649_095, 2);
    expect(r.obra.custoM2Equivalente).toBeCloseTo(4269.32, 1);
    expect(r.obra.custoM2Privativo).toBeCloseTo(5929.63, 1);
    expect(r.obra.mesFim).toBe(53);
    igualVetor('obra', f.obra, golden.obra);
    igualVetor('taxa adm', f.taxaAdm, golden.taxaAdm);
    igualVetor('manutenção', f.manutencao, golden.manutencao);
  });

  it('vendas: VGV padrão e componentes do recebimento', () => {
    expect(r.vendas.vgvPadrao).toBeCloseTo(29_912_350, 2);
    expect(r.vendas.personalizadasBruto).toBeCloseTo(8_120_000, 2);
    expect(r.vendas.personalizadasDesconto).toBeCloseTo(1_871_800, 2);
    igualVetor('sinal', r.vendas.sinal, golden.sinal);
    igualVetor('mensais', r.vendas.mensais, golden.mensais);
    igualVetor('semestrais', r.vendas.semestrais, golden.semestrais);
    igualVetor('anuais', r.vendas.anuais, golden.anuais);
    igualVetor('repasse', r.vendas.repasse, somar(golden.repasse, golden.difSemestrais, golden.difAnuais));
    igualVetor('receita líquida', f.receita, golden.receitaLiquida);
  });

  it('despesas comerciais, impostos e taxa de incorporação', () => {
    igualVetor('marketing', f.marketing, golden.marketing);
    igualVetor('comissão', f.comissao, golden.comissao);
    igualVetor('impostos s/ receita', f.impostosReceita, golden.impostosReceita);
    igualVetor('impostos s/ lucro', f.impostosLucro, golden.impostosLucro);
    igualVetor('taxa de incorporação', f.taxaIncorporacao, golden.taxaIncorporacao);
  });

  it('financiamento à produção', () => {
    igualVetor('liberação', f.financiamentoLiberado, golden.financiamento);
    igualVetor('amortização', f.financiamentoAmortizado, golden.financiamentoPago);
    igualVetor('juros', f.jurosProducao, golden.jurosProducao);
  });

  it('exposição: igual à planilha somando de volta o distrato lançado como despesa (P13)', () => {
    const opPlanilhaSemDistrato = somar(golden.exposicaoOperacional, golden.distrato);
    igualVetor('exposição operacional', f.exposicaoOperacional, opPlanilhaSemDistrato);
    igualVetor('exposição acumulada', f.exposicaoTotalAcum, acumulado(opPlanilhaSemDistrato), 0.05);
  });

  it('DRE derivada do fluxo bate com a DRE da planilha', () => {
    const g = golden.dre;
    expect(r.dre.receitaLiquida).toBeCloseTo(g.receitaLiquida, 2);
    expect(r.dre.custosOperacionais).toBeCloseTo(g.custosOperacionais, 2);
    expect(r.dre.lucroBruto).toBeCloseTo(g.lucroBruto, 2);
    expect(r.dre.despesas).toBeCloseTo(g.despesas, 2);
    expect(r.dre.lucroOperacional).toBeCloseTo(g.lucroOperacional, 2);
    expect(r.dre.impostosLucro).toBeCloseTo(g.impostos, 2);
    expect(r.dre.lucroLiquido).toBeCloseTo(g.lucro, 2);
    // A diferença entre DRE e caixa da planilha é exatamente o distrato (P13).
    expect(g.lucro - soma(golden.exposicaoOperacional)).toBeCloseTo(soma(golden.distrato), 2);
  });

  it('VPL: mesma convenção do NPV do Excel', () => {
    // Planilha: 6.679.464,98 com o distrato como despesa. Sem ele o VPL sobe; conferimos a convenção
    // recalculando o VPL da planilha a partir do fluxo dela.
    const tma = (1 + 0.15) ** (1 / 12) - 1;
    const vplPlanilha = golden.exposicaoOperacional.reduce((a, x, i) => a + x / (1 + tma) ** (i + 1), 0);
    expect(vplPlanilha).toBeCloseTo(golden.kpis.vpl, 4);
    expect(r.indicadores.vpl).toBeGreaterThan(golden.kpis.vpl);
  });

  it('exposição máxima e payback simples iguais aos da planilha (o distrato só começa depois)', () => {
    expect(r.indicadores.exposicaoMaxima).toBeCloseTo(golden.kpis.exposicaoMaxima, 2);
    expect(r.indicadores.paybackSimples).toBe(golden.kpis.payback);
  });

  it('sem ressalvas impeditivas no exemplo; DRE fecha com o caixa', () => {
    expect(r.ressalvas.filter((x) => x.nivel === 'IMPEDITIVA')).toEqual([]);
    expect(f.exposicaoTotalAcum[H - 1]).toBeCloseTo(r.dre.lucroLiquido, 2);
  });
});
