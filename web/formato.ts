const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const num2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export const moeda = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : brl.format(x));
export const moeda2 = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : brl2.format(x));
export const inteiro = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : num0.format(x));
export const decimal = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : num2.format(x));
export const pct = (x: number | null | undefined, casas = 2) =>
  x === null || x === undefined || !Number.isFinite(x) ? '—' : `${(x * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
/** Valores do fluxo em milhares, para tabelas largas. */
export const mil = (x: number) => (Math.abs(x) < 0.5 ? '' : num0.format(x / 1000));

export function rotuloMes(mesBase: string, m: number): string {
  const [a, mm] = mesBase.split('-').map(Number);
  if (!a || !mm) return String(m);
  const t = a * 12 + (mm - 1) + m;
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  return `${nomes[t % 12]}/${String(Math.floor(t / 12)).slice(2)}`;
}

/** Aceita "1.234,56", "1234.56", "12,5". */
export function lerNumero(s: string): number | null {
  const t = s.trim().replace(/\s|R\$|%/g, '');
  if (t === '' || t === '-') return null;
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}
