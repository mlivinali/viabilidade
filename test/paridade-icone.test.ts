/**
 * Paridade com o sistema EVE v3 da mentora, estudo ÍCONE (lido em 09/12/2026, somente leitura).
 * Entrada: fixtures/icone.eve.json (formato do sistema). Esperado: fixtures/icone.esperado.json.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importarEveV3 } from '../src/importar/eveV3';
import { calcular, type Fluxo } from '../src/motor/calcular';
import { soma } from '../src/motor/vetor';

const ler = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8'));
const S = ler('icone.eve.json');
const esperado = ler('icone.esperado.json');
const expandir = (rle: [number, number][]) => rle.flatMap(([x, n]) => new Array(n).fill(x));

const r = calcular(importarEveV3(S, 'ÍCONE'));

const series: [string, keyof Fluxo][] = [
  ['rec_liq', 'receita'],
  ['lote', 'terreno'],
  ['obra', 'obra'],
  ['mkt', 'marketing'],
  ['comissao', 'comissao'],
  ['imp_rec', 'impostosReceita'],
  ['taxa_adm', 'taxaAdm'],
  ['manut', 'manutencao'],
  ['taxa_incorp', 'taxaIncorporacao'],
  ['inv_in', 'investidorAporte'],
  ['inv_out', 'investidorPagamento'],
  ['exp_op', 'exposicaoOperacional'],
  ['exp_tot', 'exposicaoTotal'],
];

describe('paridade com o sistema — estudo ÍCONE', () => {
  it('mesmo horizonte (70 meses)', () => expect(r.fluxo.meses).toBe(70));

  it.each(series)('série mensal %s igual mês a mês (±1 centavo)', (chave, campo) => {
    const e = expandir(esperado.M[chave]);
    const nosso = r.fluxo[campo] as number[];
    expect(nosso).toHaveLength(e.length);
    e.forEach((x: number, i: number) => expect(Math.abs(nosso[i] - x), `mês ${i + 1}`).toBeLessThanOrEqual(0.006));
  });

  it('produto, terreno e obra', () => {
    const x = esperado.escalares;
    expect(r.mix.vgvBruto).toBeCloseTo(x.vgv_sem_permuta, 2);
    expect(r.mix.vgvLiquido).toBeCloseTo(x.vgv_liquido, 2);
    expect(r.terreno.custoCaixa).toBeCloseTo(x.itbi_total, 2);
    expect(r.obra.areaEquivalente).toBeCloseTo(x.area_total_equiv, 6);
    expect(r.obra.custoBase).toBeCloseTo(x.custo_obra_base, 1);
    expect(r.obra.custoTotal).toBeCloseTo(x.custo_obra, 1);
    expect(soma(r.obra.foraCurva)).toBeCloseTo(x.obra_fora_curva, 2);
    expect(r.obra.mesFim).toBe(x.ultimo_mes_obra);
  });

  it('indicadores (TMA 0)', () => {
    const x = esperado.escalares;
    expect(r.indicadores.vpl).toBeCloseTo(x.kpi_vpl, 2);
    expect(r.indicadores.tirAm).toBeCloseTo(x.kpi_tir_bruta, 8);
    expect(r.indicadores.mirrAm).toBeCloseTo(x.kpi_tir, 8);
    expect(r.indicadores.exposicaoMaxima).toBeCloseTo(x.kpi_exp_max, 2);
    expect(r.indicadores.paybackDefinitivo).toBe(x.kpi_payback);
  });

  it('diferença de lucro explicada: nossa DRE = caixa; a do sistema não', () => {
    const x = esperado.escalares;
    // Nosso lucro é o caixa acumulado (com investidores).
    expect(r.dre.lucroLiquido).toBeCloseTo(soma(r.fluxo.exposicaoTotal), 2);
    // O sistema lança na DRE valores que diferem do caixa em três linhas:
    const mkt = x.marketing_valor - soma(r.fluxo.marketing); // marketing previsto x distribuído (63%)
    const adm = x.desp_taxa_adm - soma(r.fluxo.taxaAdm); // 4% da obra x cronograma manual
    const inc = x.taxa_incorp_valor - soma(r.fluxo.taxaIncorporacao); // 4,85% x verbas lançadas
    expect(r.dre.lucroLiquido - (mkt + adm + inc)).toBeCloseTo(x.lucro_antes_part, 1);
  });

  it('ressalvas: marketing a 63%, verbas da taxa de incorporação acima do previsto, TMA zero', () => {
    const codigos = r.ressalvas.map((x) => x.codigo).sort();
    expect(codigos).toEqual(['MKT_DISTRIBUICAO', 'TAXA_INCORP_ESTOURO', 'TMA_ZERO']);
    expect(r.conclusao.viavel).toBe(false);
  });
});
