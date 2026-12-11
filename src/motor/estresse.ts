import { calcular, type Resultado } from './calcular';
import { migrar } from './migrar';
import type { Estudo, MapaMensal, Velocidade } from './tipos';

/**
 * Estresse aplicado ao estudo. Todos os campos são opcionais e se combinam.
 * - preco, custo: variação fracionária (0,10 = +10%), como na matriz de sensibilidade.
 * - velocidadeFator: estica (>1) ou encurta (<1) o calendário de vendas e distratos a partir da primeira venda.
 * - atrasoObraMeses: alonga o prazo da obra com o mesmo custo.
 * - jurosDeltaAm: soma à taxa mensal do financiamento à produção.
 * - indiceDeltaAa: soma à taxa anual de todos os índices de correção.
 * - distratoFator: multiplica os distratos informados.
 * - terrenoFator: multiplica o valor do terreno (preço por m², parcela em dinheiro e permutas por % ou área).
 */
export interface Estresse {
  preco?: number;
  custo?: number;
  velocidadeFator?: number;
  atrasoObraMeses?: number;
  jurosDeltaAm?: number;
  indiceDeltaAa?: number;
  distratoFator?: number;
  terrenoFator?: number;
}

function esticarMapa(m: MapaMensal, k0: number, fator: number): MapaMensal {
  const out: MapaMensal = {};
  for (const [k, x] of Object.entries(m)) {
    const mes = Math.max(1, Math.round(k0 + (Number(k) - k0) * fator));
    out[mes] = (out[mes] ?? 0) + x;
  }
  return out;
}

/** Redistribui pesos mensais em outro número de meses, preservando a curva acumulada. */
export function reamostrar(pesos: number[], n: number): number[] {
  const total = pesos.reduce((a, b) => a + b, 0);
  const acum = (x: number) => {
    // fração acumulada no ponto x ∈ [0, pesos.length], interpolando dentro do mês
    const i = Math.min(pesos.length, Math.floor(x));
    let s = 0;
    for (let j = 0; j < i; j++) s += pesos[j];
    if (i < pesos.length) s += pesos[i] * (x - i);
    return s;
  };
  return Array.from({ length: n }, (_, i) => (acum(((i + 1) * pesos.length) / n) - acum((i * pesos.length) / n)) / (total || 1));
}

export function aplicarEstresse(doc: Estudo | unknown, x: Estresse): Estudo {
  const e = migrar(doc);
  if (x.preco) for (const t of e.mix) t.precoM2 *= 1 + x.preco;
  const o = e.obra;
  if (x.custo) {
    o.custoM2Equivalente *= 1 + x.custo;
    o.projetosM2AreaTotal *= 1 + x.custo;
    o.infraM2Terreno *= 1 + x.custo;
    for (const v of o.verbas) v.valor *= 1 + x.custo;
  }
  const fv = x.velocidadeFator;
  const fd = x.distratoFator;
  if ((fv && fv !== 1) || (fd !== undefined && fd !== 1)) {
    const ajustar = (v: Velocidade): Velocidade => {
      const meses = Object.entries(v.vendasPct).filter(([, p]) => p !== 0).map(([k]) => Number(k));
      const k0 = meses.length ? Math.min(...meses) : 1;
      const dist: MapaMensal = {};
      for (const [k, p] of Object.entries(v.distratosPct)) dist[Number(k)] = p * (fd ?? 1);
      return fv && fv !== 1 ? { vendasPct: esticarMapa(v.vendasPct, k0, fv), distratosPct: esticarMapa(dist, k0, fv) } : { vendasPct: { ...v.vendasPct }, distratosPct: dist };
    };
    for (const l of e.vendas.linhas) {
      const v = typeof l.velocidade === 'string' ? e.catalogos?.velocidades?.[l.velocidade] : l.velocidade;
      if (!v) throw new Error(`Velocidade "${String(l.velocidade)}" não existe no catálogo.`);
      l.velocidade = ajustar(v);
    }
  }
  if (x.atrasoObraMeses) {
    const novo = Math.max(1, o.prazoMeses + Math.round(x.atrasoObraMeses));
    if (o.distribuicao.tipo === 'MANUAL') o.distribuicao = { tipo: 'MANUAL', pesos: reamostrar(o.distribuicao.pesos, novo) };
    o.prazoMeses = novo;
  }
  if (x.jurosDeltaAm && e.financiamento) e.financiamento.jurosAm = Math.max(0, e.financiamento.jurosAm + x.jurosDeltaAm);
  if (x.indiceDeltaAa && e.indexacao) for (const i of Object.values(e.indexacao.indices)) i.taxaAa += x.indiceDeltaAa;
  if (x.terrenoFator !== undefined && x.terrenoFator !== 1) {
    const f = x.terrenoFator;
    for (const t of e.terrenos) {
      t.valorM2 *= f;
      t.valorDinheiroMista *= f;
      const p = t.permuta;
      if (p.tipo === 'FISICA_PCT_VGV') p.pct *= f;
      else if (p.tipo === 'FISICA_AREA') p.areaPrivativa *= f;
      else if (p.tipo === 'FINANCEIRA') {
        p.pct *= f;
        p.minimo *= f;
      }
    }
  }
  return e;
}

export interface LinhaCenario {
  nome: string;
  estresse: Estresse;
  lucro: number;
  margem: number;
  vpl: number;
  exposicaoMaxima: number;
  retornoSobreExposicao: number | null;
  paybackDefinitivo: number | null;
  classificacao: Resultado['conclusao']['classificacao'];
}

const linha = (nome: string, estresse: Estresse, r: Resultado): LinhaCenario => ({
  nome,
  estresse,
  lucro: r.dre.lucroLiquido,
  margem: r.dre.margemReceita,
  vpl: r.indicadores.vpl,
  exposicaoMaxima: r.indicadores.exposicaoMaxima,
  retornoSobreExposicao: r.indicadores.retornoSobreExposicao,
  paybackDefinitivo: r.indicadores.paybackDefinitivo,
  classificacao: r.conclusao.classificacao,
});

/** Premissas padrão dos cenários. São pontos de partida editáveis, não referências de mercado. */
export const CENARIOS_PADRAO: { nome: string; estresse: Estresse }[] = [
  { nome: 'Pessimista', estresse: { preco: -0.05, custo: 0.1, velocidadeFator: 1.5, atrasoObraMeses: 6 } },
  { nome: 'Base', estresse: {} },
  { nome: 'Otimista', estresse: { preco: 0.03, custo: -0.03, velocidadeFator: 0.85 } },
];

/** Cenários lado a lado: cada um recalcula o motor inteiro. */
export function cenarios(doc: Estudo | unknown, defs = CENARIOS_PADRAO): LinhaCenario[] {
  return defs.map((d) => linha(d.nome, d.estresse, calcular(aplicarEstresse(doc, d.estresse))));
}

export interface BarraTornado {
  variavel: string;
  desfavoravel: LinhaCenario;
  favoravel: LinhaCenario;
  /** Diferença de lucro entre o lado favorável e o desfavorável. */
  amplitudeLucro: number;
  amplitudeVpl: number;
}

/** Variações padrão do tornado: uma variável por vez, as outras no caso base. */
export const TORNADO_PADRAO: { variavel: string; desfavoravel: Estresse; favoravel: Estresse }[] = [
  { variavel: 'Preço de venda (±10%)', desfavoravel: { preco: -0.1 }, favoravel: { preco: 0.1 } },
  { variavel: 'Custo de obra (±10%)', desfavoravel: { custo: 0.1 }, favoravel: { custo: -0.1 } },
  { variavel: 'Velocidade de vendas (1,5× mais lenta / 25% mais rápida)', desfavoravel: { velocidadeFator: 1.5 }, favoravel: { velocidadeFator: 0.75 } },
  { variavel: 'Prazo de obra (+6 / −3 meses)', desfavoravel: { atrasoObraMeses: 6 }, favoravel: { atrasoObraMeses: -3 } },
  { variavel: 'Distratos (dobro / metade)', desfavoravel: { distratoFator: 2 }, favoravel: { distratoFator: 0.5 } },
  { variavel: 'Juros do financiamento (±0,3 p.p. ao mês)', desfavoravel: { jurosDeltaAm: 0.003 }, favoravel: { jurosDeltaAm: -0.003 } },
  { variavel: 'Índices de correção (±2 p.p. ao ano)', desfavoravel: { indiceDeltaAa: 0.02 }, favoravel: { indiceDeltaAa: -0.02 } },
  { variavel: 'Valor do terreno (±10%)', desfavoravel: { terrenoFator: 1.1 }, favoravel: { terrenoFator: 0.9 } },
];

/** Tornado: efeito de cada variável isolada, ordenado da que mais mexe no lucro para a que menos mexe. */
export function tornado(doc: Estudo | unknown, defs = TORNADO_PADRAO): BarraTornado[] {
  return defs
    .map((d) => {
      const a = linha(d.variavel, d.desfavoravel, calcular(aplicarEstresse(doc, d.desfavoravel)));
      const b = linha(d.variavel, d.favoravel, calcular(aplicarEstresse(doc, d.favoravel)));
      return { variavel: d.variavel, desfavoravel: a, favoravel: b, amplitudeLucro: Math.abs(b.lucro - a.lucro), amplitudeVpl: Math.abs(b.vpl - a.vpl) };
    })
    .sort((a, b) => b.amplitudeLucro - a.amplitudeLucro);
}
