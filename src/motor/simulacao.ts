import { calcular } from './calcular';
import { aplicarEstresse } from './estresse';
import type { Estudo } from './tipos';

/** Distribuição triangular: mínimo, valor mais provável e máximo. */
export interface Triangular {
  min: number;
  moda: number;
  max: number;
}

export interface PremissasSimulacao {
  /** Variação do preço (fração). */
  preco?: Triangular;
  /** Variação do custo de obra (fração). */
  custo?: Triangular;
  /** Fator do calendário de vendas (1 = base; 1,5 = 50% mais lento). */
  velocidadeFator?: Triangular;
  /** Atraso da obra em meses (arredondado). */
  atrasoObraMeses?: Triangular;
  /** Soma à taxa anual dos índices de correção. */
  indiceDeltaAa?: Triangular;
  rodadas?: number;
  semente?: number;
}

/** Premissas padrão. São pontos de partida editáveis, não estatísticas de mercado. */
export const PREMISSAS_PADRAO: Required<Pick<PremissasSimulacao, 'preco' | 'custo' | 'velocidadeFator' | 'atrasoObraMeses'>> = {
  preco: { min: -0.1, moda: 0, max: 0.05 },
  custo: { min: -0.03, moda: 0, max: 0.15 },
  velocidadeFator: { min: 0.8, moda: 1, max: 2 },
  atrasoObraMeses: { min: 0, moda: 0, max: 9 },
};

/** Gerador determinístico (mulberry32): a mesma semente repete a simulação. */
function gerador(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sortearTriangular(t: Triangular, u: number): number {
  if (t.max <= t.min) return t.min;
  const c = (t.moda - t.min) / (t.max - t.min);
  return u < c ? t.min + Math.sqrt(u * (t.max - t.min) * (t.moda - t.min)) : t.max - Math.sqrt((1 - u) * (t.max - t.min) * (t.max - t.moda));
}

export interface Percentis {
  p10: number;
  p50: number;
  p90: number;
  media: number;
}

export interface ResultadoSimulacao {
  rodadas: number;
  semente: number;
  lucro: Percentis;
  margem: Percentis;
  vpl: Percentis;
  /** Exposição máxima (valores negativos; p10 é o pior decil). */
  exposicaoMaxima: Percentis;
  probVplNegativo: number;
  probPrejuizo: number;
  /** Probabilidade de a margem ficar abaixo da mínima do estudo (null sem margem mínima). */
  probMargemAbaixoMinimo: number | null;
  probInviavel: number;
}

const percentis = (xs: number[]): Percentis => {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p: number) => {
    const pos = p * (s.length - 1);
    const i = Math.floor(pos);
    return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (pos - i);
  };
  return { p10: q(0.1), p50: q(0.5), p90: q(0.9), media: s.reduce((a, b) => a + b, 0) / s.length };
};

/** Simulação de Monte Carlo: sorteia as premissas, recalcula o motor inteiro e resume a distribuição dos resultados. */
export function simular(doc: Estudo | unknown, premissas: PremissasSimulacao = {}): ResultadoSimulacao {
  const p = { ...PREMISSAS_PADRAO, ...premissas };
  const n = Math.max(10, Math.round(premissas.rodadas ?? 500));
  const semente = premissas.semente ?? 12345;
  const rnd = gerador(semente);
  const margemMinima = aplicarEstresse(doc, {}).criterios?.margemMinima;
  const lucro: number[] = [];
  const margem: number[] = [];
  const vpl: number[] = [];
  const exposicao: number[] = [];
  let inviavel = 0;
  for (let i = 0; i < n; i++) {
    const r = calcular(
      aplicarEstresse(doc, {
        preco: sortearTriangular(p.preco, rnd()),
        custo: sortearTriangular(p.custo, rnd()),
        velocidadeFator: sortearTriangular(p.velocidadeFator, rnd()),
        atrasoObraMeses: Math.round(sortearTriangular(p.atrasoObraMeses, rnd())),
        indiceDeltaAa: p.indiceDeltaAa ? sortearTriangular(p.indiceDeltaAa, rnd()) : undefined,
      }),
    );
    lucro.push(r.dre.lucroLiquido);
    margem.push(r.dre.margemReceita);
    vpl.push(r.indicadores.vpl);
    exposicao.push(r.indicadores.exposicaoMaxima);
    if (!r.conclusao.viavel) inviavel++;
  }
  const frac = (xs: number[], cond: (x: number) => boolean) => xs.filter(cond).length / xs.length;
  return {
    rodadas: n,
    semente,
    lucro: percentis(lucro),
    margem: percentis(margem),
    vpl: percentis(vpl),
    exposicaoMaxima: percentis(exposicao),
    probVplNegativo: frac(vpl, (x) => x < 0),
    probPrejuizo: frac(lucro, (x) => x < 0),
    probMargemAbaixoMinimo: margemMinima === undefined ? null : frac(margem, (x) => x < margemMinima),
    probInviavel: inviavel / n,
  };
}
