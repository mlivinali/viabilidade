import { calcular } from './calcular';
import { migrar } from './migrar';
import type { Estudo } from './tipos';

export interface UnidadeTabela {
  tipologiaId: string;
  tipologia: string;
  /** Ordem da unidade dentro da tipologia (1 = primeira). */
  ordem: number;
  nome: string;
  areaPrivativa: number;
  precoTabela: number;
  ajustePct: number;
  /** Preço sugerido: valor digitado, ou tabela × (1 + ajuste). */
  precoSugerido: number;
  /** Custo total do empreendimento rateado pela área privativa. */
  custoRateado: number;
  margemUnidade: number;
}

export interface ResultadoTabela {
  unidades: UnidadeTabela[];
  vgvTabela: number;
  vgvSugerido: number;
  /** vgvSugerido − vgvTabela. */
  diferenca: number;
}

/**
 * Tabela de vendas unidade a unidade. Os ajustes de `estudo.tabelaVendas.unidades` são aplicados na ordem,
 * dentro de cada tipologia (o primeiro ajuste de uma tipologia vale para a primeira unidade dela, e assim por diante).
 */
export function tabelaVendas(doc: Estudo | unknown): ResultadoTabela {
  const e = migrar(doc);
  const r = calcular(e);
  const custoTotal = r.dre.custosOperacionais + r.dre.despesas + r.dre.impostosLucro;
  const custoM2 = r.mix.areaPrivativa > 0 ? custoTotal / r.mix.areaPrivativa : 0;
  const ajustes = new Map<string, NonNullable<Estudo['tabelaVendas']>['unidades']>();
  for (const u of e.tabelaVendas?.unidades ?? []) ajustes.set(u.tipologiaId, [...(ajustes.get(u.tipologiaId) ?? []), u]);
  const unidades: UnidadeTabela[] = [];
  for (const t of e.mix) {
    const precoTabela = t.areaPrivativa * t.precoM2;
    const lista = ajustes.get(t.id) ?? [];
    for (let i = 0; i < t.quantidade; i++) {
      const a = lista[i];
      const ajustePct = a?.ajustePct ?? 0;
      const precoSugerido = a?.precoManual ?? precoTabela * (1 + ajustePct);
      const custoRateado = custoM2 * t.areaPrivativa;
      unidades.push({
        tipologiaId: t.id,
        tipologia: t.nome,
        ordem: i + 1,
        nome: a?.nome ?? `${t.nome} ${i + 1}`,
        areaPrivativa: t.areaPrivativa,
        precoTabela,
        ajustePct,
        precoSugerido,
        custoRateado,
        margemUnidade: precoSugerido > 0 ? (precoSugerido - custoRateado) / precoSugerido : 0,
      });
    }
  }
  const vgvTabela = unidades.reduce((a, u) => a + u.precoTabela, 0);
  const vgvSugerido = unidades.reduce((a, u) => a + u.precoSugerido, 0);
  return { unidades, vgvTabela, vgvSugerido, diferenca: vgvSugerido - vgvTabela };
}
