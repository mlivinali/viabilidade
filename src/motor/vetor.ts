/** Vetor mensal: índice 0 = mês 1. */
export type Vetor = number[];

export const zeros = (n: number): Vetor => new Array(n).fill(0);

export const soma = (v: Vetor): number => v.reduce((a, b) => a + b, 0);

export const somar = (...vs: Vetor[]): Vetor => {
  const n = Math.max(...vs.map((v) => v.length));
  const out = zeros(n);
  for (const v of vs) v.forEach((x, i) => (out[i] += x));
  return out;
};

export const escalar = (v: Vetor, k: number): Vetor => v.map((x) => x * k);

export const acumulado = (v: Vetor): Vetor => {
  let s = 0;
  return v.map((x) => (s += x));
};

/** Lança `valor` no mês `mes` (1-based) se estiver no horizonte; devolve false se ficou fora. */
export const lancar = (v: Vetor, mes: number, valor: number): boolean => {
  if (mes < 1 || mes > v.length) return false;
  v[mes - 1] += valor;
  return true;
};

/** Converte mapa { mês: valor } em vetor. */
export const deMapa = (mapa: Record<number, number>, n: number): Vetor => {
  const v = zeros(n);
  for (const [k, x] of Object.entries(mapa)) lancar(v, Number(k), x);
  return v;
};

/** Último mês (1-based) com valor diferente de zero no mapa. */
export const ultimoMesMapa = (mapa: Record<number, number>): number =>
  Math.max(0, ...Object.entries(mapa).filter(([, x]) => x !== 0).map(([k]) => Number(k)));
