import { describe, expect, it } from 'vitest';
import estudoJson from './fixtures/planilha-exemplo.estudo.json';
import { calcular } from '../src/motor/calcular';
import { curvaS, pesosObra } from '../src/motor/produto';
import { mirr, paybackDefinitivo, tir, vpl } from '../src/motor/indicadores';
import type { Estudo, PlanoPagamento } from '../src/motor/tipos';
import { soma } from '../src/motor/vetor';

const base = () => structuredClone(estudoJson) as unknown as Estudo;

describe('curvas de obra', () => {
  it('curva S é simétrica, vai de 0 a 1 e os pesos somam 1', () => {
    for (const a of [1.7, 2.2, 2.8]) {
      expect(curvaS(0, a)).toBe(0);
      expect(curvaS(1, a)).toBe(1);
      expect(curvaS(0.5, a)).toBeCloseTo(0.5, 12);
      expect(curvaS(0.3, a) + curvaS(0.7, a)).toBeCloseTo(1, 12);
      expect(soma(pesosObra(30, { tipo: 'CURVA_S', expoente: a }))).toBeCloseTo(1, 12);
    }
  });
  it('distribuição manual é normalizada e valida o tamanho', () => {
    expect(pesosObra(3, { tipo: 'MANUAL', pesos: [1, 2, 1] })).toEqual([0.25, 0.5, 0.25]);
    expect(() => pesosObra(3, { tipo: 'MANUAL', pesos: [1, 1] })).toThrow();
  });
});

describe('indicadores financeiros', () => {
  it('VPL segue a convenção do Excel (primeiro fluxo descontado 1 período)', () => {
    expect(vpl(0.1, [110])).toBeCloseTo(100, 10);
  });
  it('TIR de um fluxo simples', () => {
    expect(tir([-100, 110])).toBeCloseTo(0.1, 6);
  });
  it('MIRR de um fluxo de dois períodos é a própria taxa de retorno', () => {
    expect(mirr([-100, 121], 0.05)).toBeCloseTo(0.21, 10);
  });
  it('payback definitivo ignora recuperações temporárias', () => {
    expect(paybackDefinitivo([-10, 5, -3, 4, 8])).toBe(4);
  });
});

describe('invariantes do motor', () => {
  it('DRE fecha com o caixa também com custo de distrato, investidor e curva S', () => {
    const e = base();
    e.vendas.custoDistratoPct = 0.1;
    e.obra.distribuicao = { tipo: 'CURVA_S', expoente: 2.2 };
    (e.vendas.linhas[0].plano as PlanoPagamento).contagemIntermediarias = 'PRAZO_RESTANTE';
    e.investidores = [{ nome: 'Fundo', aportes: [{ mes: 20, valor: 2_000_000 }], remuneracaoAa: 0.18, mesPrimeiroPagamento: 40, nParcelas: 6 }];
    const r = calcular(e);
    expect(r.fluxo.exposicaoTotalAcum[r.fluxo.meses - 1]).toBeCloseTo(r.dre.lucroLiquido, 2);
    expect(r.ressalvas.find((x) => x.codigo === 'INVARIANTE_DRE_CAIXA')).toBeUndefined();
    expect(r.dre.custoDistrato).toBeCloseTo(0.04 * r.vendas.vgvPadrao * 0.1, 2);
    expect(r.dre.jurosInvestidor).toBeGreaterThan(0);
  });

  it('receita total = VGV líquido − desconto das personalizadas quando tudo é vendido', () => {
    const r = calcular(base());
    expect(soma(r.fluxo.receita)).toBeCloseTo(r.mix.vgvLiquido - r.vendas.personalizadasDesconto, 2);
  });

  it('regra PRAZO_RESTANTE paga as mesmas anuais em mais parcelas que a legada', () => {
    const e = base();
    (e.vendas.linhas[0].plano as PlanoPagamento).contagemIntermediarias = 'PRAZO_RESTANTE';
    const r = calcular(e);
    expect(soma(r.vendas.anuais)).toBeCloseTo(soma(calcular(base()).vendas.anuais), 2);
    expect(r.vendas.anuais.filter((x) => x !== 0).length).toBeGreaterThan(
      calcular(base()).vendas.anuais.filter((x) => x !== 0).length,
    );
  });

  it('venda depois do fim da obra: mensais e intermediárias vão para o repasse, nada se perde', () => {
    const e = base();
    e.vendas.linhas[0].velocidade = { vendasPct: { 11: 0.5, 60: 0.5 }, distratosPct: {} };
    const r = calcular(e);
    expect(soma(r.fluxo.receita)).toBeCloseTo(r.mix.vgvLiquido - r.vendas.personalizadasDesconto, 2);
    expect(r.vendas.repasse[59]).toBeCloseTo(0.5 * r.vendas.vgvPadrao * 0.75, 2);
  });
});

describe('ressalvas e conclusão', () => {
  it('marketing com distribuição de 63% gera ressalva impeditiva (caso observado no sistema da mentora)', () => {
    const e = base();
    e.despesas.marketingDistribuicao = { 7: 0.1, 8: 0.1, 9: 0.13, 10: 0.3 };
    const r = calcular(e);
    expect(r.ressalvas.some((x) => x.codigo === 'MKT_DISTRIBUICAO' && x.nivel === 'IMPEDITIVA')).toBe(true);
    expect(r.conclusao.viavel).toBe(false);
  });

  it('TMA zero nunca resulta em "viável"', () => {
    const e = base();
    e.tmaAa = 0;
    const r = calcular(e);
    expect(r.conclusao.viavel).toBe(false);
    expect(r.ressalvas.some((x) => x.codigo === 'TMA_ZERO')).toBe(true);
  });

  it('margem mínima reprova estudo com margem abaixo da faixa', () => {
    const e = base();
    e.criterios = { margemMinima: 0.25 };
    const r = calcular(e);
    expect(r.conclusao.viavel).toBe(false);
    expect(r.conclusao.motivos.join(' ')).toMatch(/Margem/);
  });
});
