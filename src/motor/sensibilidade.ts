import { calcular, type Resultado } from './calcular';
import { migrar } from './migrar';
import type { Estudo } from './tipos';

/**
 * Variação de preço e de custo aplicada ao estudo:
 * - preço: todas as tipologias (precoM2), o que alcança linhas, personalizadas e permutas por valor;
 * - custo: custo/m² equivalente, projetos, infra e verbas de obra.
 */
export function aplicarVariacao(doc: Estudo | unknown, variacaoPreco: number, variacaoCusto: number): Estudo {
  const e = migrar(doc);
  for (const t of e.mix) t.precoM2 *= 1 + variacaoPreco;
  const o = e.obra;
  o.custoM2Equivalente *= 1 + variacaoCusto;
  o.projetosM2AreaTotal *= 1 + variacaoCusto;
  o.infraM2Terreno *= 1 + variacaoCusto;
  for (const v of o.verbas) v.valor *= 1 + variacaoCusto;
  return e;
}

export interface CelulaSensibilidade {
  variacaoPreco: number;
  variacaoCusto: number;
  vpl: number;
  mirrAa: number | null;
  exposicaoMaxima: number;
  margem: number;
  roi: number;
  lucro: number;
  paybackDefinitivo: number | null;
  viavel: boolean;
}

export const VARIACOES_PADRAO = [-0.1, -0.05, 0, 0.05, 0.1];

/** Matriz preço × custo: recalcula o motor inteiro em cada célula. Linhas = preço, colunas = custo. */
export function matrizSensibilidade(
  doc: Estudo | unknown,
  precos: number[] = VARIACOES_PADRAO,
  custos: number[] = VARIACOES_PADRAO,
): CelulaSensibilidade[][] {
  return precos.map((dp) =>
    custos.map((dc) => {
      const r: Resultado = calcular(aplicarVariacao(doc, dp, dc));
      return {
        variacaoPreco: dp,
        variacaoCusto: dc,
        vpl: r.indicadores.vpl,
        mirrAa: r.indicadores.mirrAa,
        exposicaoMaxima: r.indicadores.exposicaoMaxima,
        margem: r.dre.margemReceita,
        roi: r.indicadores.roi,
        lucro: r.dre.lucroLiquido,
        paybackDefinitivo: r.indicadores.paybackDefinitivo,
        viavel: r.conclusao.viavel,
      };
    }),
  );
}

type Parcial<T> = { [K in keyof T]?: T[K] extends (infer U)[] ? U[] : T[K] extends object ? Parcial<T[K]> : T[K] };

/**
 * Cenário "e se": aplica um ajuste parcial ao estudo (objetos são mesclados; listas e valores, substituídos).
 * Ex.: cenario(estudo, { tmaAa: 0.18, obra: { prazoMeses: 40 } }).
 */
export function cenario(doc: Estudo | unknown, ajuste: Parcial<Estudo>): Estudo {
  const mesclar = (alvo: Record<string, unknown>, a: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(a)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && alvo[k] && typeof alvo[k] === 'object' && !Array.isArray(alvo[k]))
        mesclar(alvo[k] as Record<string, unknown>, v as Record<string, unknown>);
      else alvo[k] = structuredClone(v);
    }
  };
  const e = migrar(doc);
  mesclar(e as unknown as Record<string, unknown>, ajuste as Record<string, unknown>);
  return e;
}
