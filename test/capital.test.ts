import { describe, expect, it } from 'vitest';
import v2 from './fixtures/planilha-exemplo.estudo.json';
import { calcular } from '../src/motor/calcular';
import { calcularInvestidores } from '../src/motor/financiamento';
import type { Estudo } from '../src/motor/tipos';
import { soma } from '../src/motor/vetor';

const base = () => structuredClone(v2) as unknown as Estudo;
const fechaDreCaixa = (e: Estudo) => {
  const r = calcular(e);
  expect(r.fluxo.exposicaoTotalAcum[r.fluxo.meses - 1]).toBeCloseTo(r.dre.lucroLiquido, 2);
  expect(r.ressalvas.find((x) => x.codigo === 'INVARIANTE_DRE_CAIXA')).toBeUndefined();
  return r;
};

describe('financiamento por % da obra com travas', () => {
  it('sem travas reproduz o comportamento da planilha', () => {
    const r = calcular(base());
    expect(soma(r.fluxo.financiamentoLiberado)).toBeCloseTo(0.28 * 21_649_095, 2);
  });

  it('com travas: nada antes de atingir os mínimos; no mês da liberação, libera o executado acumulado', () => {
    const e = base();
    e.financiamento = { pctObra: 0.28, jurosAm: 0.012, travas: { avancoObraMin: 0.2, vendasMin: 0.5 } };
    const r = fechaDreCaixa(e);
    // obra linear em 36 meses a partir do mês 18: 20% acumulado no fim do 8º mês (mês 25)
    const primeiro = r.fluxo.financiamentoLiberado.findIndex((x) => x > 0) + 1;
    expect(primeiro).toBe(25);
    expect(r.fluxo.financiamentoLiberado[24]).toBeCloseTo(0.28 * 8 * (21_649_095 / 36), 2);
    expect(r.fluxo.financiamentoLiberado[25]).toBeCloseTo(0.28 * (21_649_095 / 36), 2);
    expect(soma(r.fluxo.financiamentoLiberado)).toBeCloseTo(0.28 * 21_649_095, 2);
  });

  it('travas nunca atingidas geram observação e nenhuma liberação', () => {
    const e = base();
    e.financiamento = { pctObra: 0.28, jurosAm: 0.012, travas: { avancoObraMin: 0.2, vendasMin: 1.5 } };
    const r = calcular(e);
    expect(soma(r.fluxo.financiamentoLiberado)).toBe(0);
    expect(r.ressalvas.some((x) => x.codigo === 'FIN_SEM_LIBERACAO')).toBe(true);
  });

  it('custos embutidos entram no caixa e na DRE', () => {
    const e = base();
    e.financiamento = { pctObra: 0.28, jurosAm: 0.012, custoEmbutidoPct: 0.02 };
    const r = fechaDreCaixa(e);
    expect(r.dre.custosEmbutidos).toBeCloseTo(0.02 * 0.28 * 21_649_095, 2);
  });
});

describe('financiamento por exposição (linha rotativa)', () => {
  const comPoucasVendas = () => {
    const e = base();
    // vendas só depois da obra para forçar déficit durante a construção
    e.vendas.personalizadas = [];
    e.vendas.linhas[0].velocidade = { vendasPct: { 50: 0.5, 52: 0.5 }, distratosPct: {} };
    return e;
  };

  it('saca o déficit até o limite e quita no mês de quitação; caixa próprio nunca abaixo do déficit não coberto', () => {
    const e = comPoucasVendas();
    e.financiamento = { modo: 'EXPOSICAO', limite: 15_000_000, jurosAm: 0.012, custoEmbutidoPct: 0.01 };
    const r = fechaDreCaixa(e);
    const saldo = r.fluxo.saldoDevedorProducao;
    expect(Math.max(...saldo)).toBeLessThanOrEqual(15_000_000 + 1e-6);
    expect(Math.max(...saldo)).toBeCloseTo(15_000_000, 0); // limite é atingido neste cenário
    expect(saldo[r.obra.mesFim + 2]).toBe(0); // quitado no repasse (fim + 3)
    // enquanto há limite disponível, a linha cobre o déficit do mês: o caixa próprio não cai
    const inicio = e.obra.mesInicio;
    const antes = r.fluxo.exposicaoOperacionalAcum[inicio - 2];
    const primeiroNoLimite = saldo.findIndex((x) => x >= 15_000_000 - 1e-6) + 1;
    for (let m = inicio; m < primeiroNoLimite; m++) expect(r.fluxo.exposicaoOperacionalAcum[m - 1]).toBeCloseTo(antes, 2);
    // depois de atingir o limite, o déficit volta para o capital próprio
    expect(r.fluxo.exposicaoOperacionalAcum[primeiroNoLimite]).toBeLessThan(antes);
  });

  it('com limite alto, o caixa próprio fica estável durante a obra', () => {
    const e = comPoucasVendas();
    e.financiamento = { modo: 'EXPOSICAO', limite: 1e9, jurosAm: 0.01 };
    const r = fechaDreCaixa(e);
    const antes = r.fluxo.exposicaoOperacionalAcum[e.obra.mesInicio - 2];
    for (let m = e.obra.mesInicio; m <= r.obra.mesFim; m++)
      expect(r.fluxo.exposicaoOperacionalAcum[m - 1]).toBeCloseTo(antes, 2);
  });
});

describe('investidores', () => {
  it('aportes múltiplos com juros compostos e devolução em bala', () => {
    const r = calcularInvestidores(
      [{ nome: 'A', aportes: [{ mes: 1, valor: 100 }, { mes: 7, valor: 100 }], remuneracaoAa: 0.12, mesPrimeiroPagamento: 13, nParcelas: 1 }],
      20,
    );
    const d = 1.12 ** (1 / 12) - 1;
    expect(r.pagamentos[12]).toBeCloseTo(100 * 1.12 + 100 * (1 + d) ** 6, 10);
    expect(r.juros).toBeCloseTo(r.pagamentos[12] - 200, 10);
  });

  it('devolução parcelada: valor presente das parcelas à taxa = saldo no 1º pagamento', () => {
    const r = calcularInvestidores([{ nome: 'B', aportes: [{ mes: 1, valor: 1000 }], remuneracaoAa: 0.2, mesPrimeiroPagamento: 10, nParcelas: 6 }], 20);
    const d = 1.2 ** (1 / 12) - 1;
    const vp = r.pagamentos.slice(9, 15).reduce((a, p, j) => a + p / (1 + d) ** j, 0);
    expect(vp).toBeCloseTo(r.itens[0].valorDevolucao, 8);
  });

  it('formato antigo { capital, mesEntrada } é migrado', () => {
    const e = base() as unknown as Record<string, unknown>;
    e.investidores = [{ nome: 'Fundo', capital: 1_000_000, mesEntrada: 20, remuneracaoAa: 0.15, mesPrimeiroPagamento: 40, nParcelas: 1 }];
    const r = calcular(e);
    expect(soma(r.fluxo.investidorAporte)).toBe(1_000_000);
  });
});
