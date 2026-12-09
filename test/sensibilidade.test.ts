import { describe, expect, it } from 'vitest';
import v2 from './fixtures/planilha-exemplo.estudo.json';
import { calcular } from '../src/motor/calcular';
import { aplicarVariacao, cenario, matrizSensibilidade } from '../src/motor/sensibilidade';

describe('sensibilidade preço × custo', () => {
  const m = matrizSensibilidade(v2);

  it('matriz 5×5 com a célula central igual ao caso base', () => {
    expect(m).toHaveLength(5);
    m.forEach((l) => expect(l).toHaveLength(5));
    expect(m[2][2].lucro).toBeCloseTo(calcular(v2).dre.lucroLiquido, 6);
  });

  it('lucro cresce com o preço e cai com o custo', () => {
    for (let i = 0; i < 5; i++)
      for (let j = 1; j < 5; j++) {
        expect(m[i][j].lucro).toBeLessThan(m[i][j - 1].lucro);
        expect(m[j][i].lucro).toBeGreaterThan(m[j - 1][i].lucro);
      }
  });

  it('variação de custo escala exatamente o custo de obra', () => {
    const r = calcular(aplicarVariacao(v2, 0, 0.1));
    expect(r.obra.custoTotal).toBeCloseTo(21_649_095 * 1.1, 2);
    const p = calcular(aplicarVariacao(v2, -0.05, 0));
    expect(p.mix.vgvBruto).toBeCloseTo(40_895_000 * 0.95, 2);
  });

  it('não altera o estudo original', () => {
    const antes = JSON.stringify(v2);
    aplicarVariacao(v2, 0.1, 0.1);
    cenario(v2, { tmaAa: 0.3 });
    expect(JSON.stringify(v2)).toBe(antes);
  });
});

describe('cenários e se', () => {
  it('mescla objetos e substitui valores', () => {
    const e = cenario(v2, { tmaAa: 0.2, obra: { prazoMeses: 40 } });
    expect(e.tmaAa).toBe(0.2);
    expect(e.obra.prazoMeses).toBe(40);
    expect(e.obra.custoM2Equivalente).toBe(3500);
    expect(calcular(e).obra.mesFim).toBe(57);
  });
});
