import { calcular } from './calcular';
import { migrar } from './migrar';
import type { Estudo, LinhaImposto } from './tipos';

export interface LinhaComparacao {
  nome: string;
  vgvBruto: number;
  unidades: number;
  lucro: number;
  margem: number;
  vpl: number;
  mirrAa: number | null;
  exposicaoMaxima: number;
  retornoSobreExposicao: number | null;
  paybackDefinitivo: number | null;
  impostos: number;
  classificacao: 'VIAVEL' | 'VIAVEL_COM_PENDENCIAS' | 'INVIAVEL';
  ressalvasImpeditivas: number;
}

/** Vários estudos (terrenos, produtos ou versões) lado a lado. */
export function compararEstudos(itens: { nome: string; estudo: Estudo | unknown }[]): LinhaComparacao[] {
  return itens.map(({ nome, estudo }) => {
    const r = calcular(estudo);
    return {
      nome,
      vgvBruto: r.mix.vgvBruto,
      unidades: r.mix.unidades,
      lucro: r.dre.lucroLiquido,
      margem: r.dre.margemReceita,
      vpl: r.indicadores.vpl,
      mirrAa: r.indicadores.mirrAa,
      exposicaoMaxima: r.indicadores.exposicaoMaxima,
      retornoSobreExposicao: r.indicadores.retornoSobreExposicao,
      paybackDefinitivo: r.indicadores.paybackDefinitivo,
      impostos: r.dre.impostosReceita + r.dre.impostosLucro,
      classificacao: r.conclusao.classificacao,
      ressalvasImpeditivas: r.ressalvas.filter((x) => x.nivel === 'IMPEDITIVA').length,
    };
  });
}

/**
 * Compara o estudo com conjuntos alternativos de alíquotas (ex.: RET × outro regime informado pelo usuário).
 * O motor não traz alíquotas de outros regimes: elas devem ser informadas e conferidas com o contador.
 */
export function compararTributacao(doc: Estudo | unknown, alternativas: { nome: string; impostos: LinhaImposto[] }[]): LinhaComparacao[] {
  const base = migrar(doc);
  return compararEstudos([
    { nome: 'Estudo atual', estudo: base },
    ...alternativas.map((a) => ({ nome: a.nome, estudo: { ...migrar(doc), impostos: a.impostos, tributacao: undefined } })),
  ]);
}
