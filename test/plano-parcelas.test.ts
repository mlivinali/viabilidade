import { describe, expect, it } from 'vitest';
import { distribuirCoorte, type ComponentesRecebimento } from '../src/motor/vendas';
import type { PlanoPagamento } from '../src/motor/tipos';
import { soma, zeros } from '../src/motor/vetor';

const H = 40;
const vazio = (): ComponentesRecebimento => ({
  sinal: zeros(H), mensais: zeros(H), trimestrais: zeros(H), semestrais: zeros(H), anuais: zeros(H), baloes: zeros(H), repasse: zeros(H),
});
const base: PlanoPagamento = {
  sinalPct: 0.2, mensaisPct: 0, semestraisPct: 0, anuaisPct: 0, repasseMesesAposObra: 2, contagemIntermediarias: 'PRAZO_RESTANTE',
};
const rodar = (p: Partial<PlanoPagamento>, k = 5, fim = 20) => {
  const out = vazio();
  distribuirCoorte({ plano: { ...base, ...p }, mesFimObra: fim, primeiroMesVendas: k, mesRepasse: fim + 2 }, 1000, k, out);
  return out;
};
const total = (o: ComponentesRecebimento) => Object.values(o).reduce((a, v) => a + soma(v), 0);

describe('plano com número fixo de parcelas', () => {
  it('mensais: n parcelas a partir do mês seguinte à venda', () => {
    const o = rodar({ mensaisPct: 0.4, nParcelas: { mensais: 4 } });
    expect(o.mensais.slice(5, 9)).toEqual([100, 100, 100, 100]);
    expect(o.repasse[21]).toBeCloseTo(400, 9);
    expect(total(o)).toBeCloseTo(1000, 9);
  });

  it('trimestrais e semestrais caem em k−1+período', () => {
    const o = rodar({ trimestraisPct: 0.3, semestraisPct: 0.2, nParcelas: { trimestrais: 3, semestrais: 2 } });
    expect([7, 10, 13].map((m) => o.trimestrais[m - 1])).toEqual([100, 100, 100]);
    expect([10, 16].map((m) => o.semestrais[m - 1])).toEqual([100, 100]);
  });

  it('FIM_OBRA: parcelas além da entrega não são lançadas e o valor delas vai ao repasse', () => {
    const o = rodar({ mensaisPct: 0.6, nParcelas: { mensais: 30 }, limite: 'FIM_OBRA' }, 5, 20);
    // cabem os meses 6..20 = 15 parcelas de 600/30 = 20
    expect(o.mensais.filter((x) => x !== 0)).toHaveLength(15);
    expect(o.mensais[19]).toBeCloseTo(20, 9);
    expect(o.repasse[21]).toBeCloseTo(1000 - 200 - 300, 9);
  });

  it('carência empurra o início; balão antes da venda vai ao repasse; repasse em parcelas', () => {
    const o = rodar({ mensaisPct: 0.2, nParcelas: { mensais: 2 }, carenciaMeses: 3, baloes: [{ mes: 12, pct: 0.1 }, { mes: 2, pct: 0.1 }], repasseParcelas: 2 });
    expect(o.mensais[8]).toBe(100); // mês 9 = 5 + 1 + 3
    expect(o.mensais[9]).toBe(100);
    expect(o.baloes[11]).toBe(100);
    expect(o.repasse[21]).toBeCloseTo(250, 9);
    expect(o.repasse[22]).toBeCloseTo(250, 9);
    expect(total(o)).toBeCloseTo(1000, 9);
  });

  it('plano acima de 100% é reescalado (sem receita fantasma)', () => {
    const o = rodar({ sinalPct: 0.6, mensaisPct: 0.6, nParcelas: { mensais: 2 } });
    expect(total(o)).toBeCloseTo(1000, 9);
    expect(o.sinal[4]).toBeCloseTo(500, 9);
  });
});
