import type { Vetor } from './vetor';

export const taxaMensal = (aa: number): number => (1 + aa) ** (1 / 12) - 1;

/** VPL com o primeiro fluxo descontado em 1 período (mesma convenção da função NPV do Excel). */
export function vpl(taxa: number, fluxo: Vetor): number {
  return fluxo.reduce((acc, x, i) => acc + x / (1 + taxa) ** (i + 1), 0);
}

/**
 * TIR mensal por varredura de sinal e bissecção. Devolve a menor raiz encontrada ou null.
 * Fluxos com várias trocas de sinal podem ter mais de uma raiz: por isso a MIRR é o indicador principal.
 */
export function tir(fluxo: Vetor): number | null {
  const f = (r: number) => fluxo.reduce((acc, x, i) => acc + x / (1 + r) ** (i + 1), 0);
  const passos: number[] = [];
  for (let r = -0.99; r <= 10; r += r < 1 ? 0.001 : 0.05) passos.push(r);
  for (let i = 1; i < passos.length; i++) {
    let a = passos[i - 1];
    let b = passos[i];
    let fa = f(a);
    const fb = f(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb) || fa * fb > 0) continue;
    for (let it = 0; it < 200; it++) {
      const m = (a + b) / 2;
      const fm = f(m);
      if (fa * fm <= 0) b = m;
      else {
        a = m;
        fa = fm;
      }
    }
    return (a + b) / 2;
  }
  return null;
}

/**
 * TIR modificada: entradas capitalizadas à taxa até o último mês, saídas descontadas à taxa até o mês 1.
 * MIRR = (VF entradas / VP saídas)^(1/(n-1)) - 1.
 */
export function mirr(fluxo: Vetor, taxa: number): number | null {
  const n = fluxo.length;
  let vf = 0;
  let vp = 0;
  fluxo.forEach((x, i) => {
    if (x > 0) vf += x * (1 + taxa) ** (n - 1 - i);
    else vp += -x / (1 + taxa) ** i;
  });
  if (vp === 0 || vf === 0 || n < 2) return null;
  return (vf / vp) ** (1 / (n - 1)) - 1;
}

/** Primeiro mês com acumulado positivo (critério da planilha). */
export function paybackSimples(acumulado: Vetor): number | null {
  const i = acumulado.findIndex((x) => x > 0);
  return i < 0 ? null : i + 1;
}

/** Mês seguinte ao último acumulado ≤ 0 (o caixa não volta a ficar negativo depois dele). */
export function paybackDefinitivo(acumulado: Vetor): number | null {
  let ultimo = -1;
  acumulado.forEach((x, i) => {
    if (x <= 0) ultimo = i;
  });
  if (ultimo === acumulado.length - 1) return null;
  return ultimo + 2;
}
