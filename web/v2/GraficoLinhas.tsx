import { useState } from 'react';
import { moeda, rotuloMes } from '../formato';

export interface Serie {
  nome: string;
  cor: string;
  valores: number[];
  tracejada?: boolean;
}

const curto = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : a >= 1e3 ? `${(a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil` : a.toFixed(0);
  return v < 0 ? `−${s}` : s;
};

/** Linhas mensais em R$ num só eixo, com linha do zero, legenda e dica ao passar o mouse. */
export function GraficoLinhas({ series, mesBase, de = 1, ate, altura = 220 }: { series: Serie[]; mesBase: string; de?: number; ate?: number; altura?: number }) {
  const n = ate ?? Math.max(...series.map((s) => s.valores.length));
  const meses = Array.from({ length: n - de + 1 }, (_, k) => de + k);
  const val = (s: Serie, m: number) => s.valores[m - 1] ?? 0;
  const todos = series.flatMap((s) => meses.map((m) => val(s, m)));
  const bruto = { min: Math.min(0, ...todos), max: Math.max(0, ...todos) };
  if (bruto.max - bruto.min < 1) bruto.max = bruto.min + 1;
  // Passo "redondo" (1, 2 ou 5 × 10^k) para as linhas de grade.
  const alvo = (bruto.max - bruto.min) / 4;
  const pot = 10 ** Math.floor(Math.log10(alvo));
  const passoY = [1, 2, 5, 10].map((m) => m * pot).find((x) => x >= alvo) ?? 10 * pot;
  const min = Math.floor(bruto.min / passoY) * passoY;
  const max = Math.ceil(bruto.max / passoY) * passoY;
  const [foco, setFoco] = useState<number | null>(null);
  const W = 900;
  const H = altura;
  const ml = 58;
  const mr = 10;
  const mt = 10;
  const mb = 24;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const x = (k: number) => ml + (meses.length === 1 ? pw / 2 : (k * pw) / (meses.length - 1));
  const y = (v: number) => mt + ((max - v) / (max - min)) * ph;
  const passo = Math.ceil(meses.length / 12);
  const ticks: number[] = [];
  for (let t = min; t <= max + passoY / 2; t += passoY) ticks.push(Math.abs(t) < passoY / 1e6 ? 0 : t);
  return (
    <div className="grafico-linhas">
      {series.length > 1 && (
        <div className="grafico-legenda">
          {series.map((s) => (
            <span key={s.nome}>
              <i className="leg-linha" style={{ background: s.cor }} /> {s.nome}
            </span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.nome).join(', ')} onMouseLeave={() => setFoco(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} stroke="#eceef4" />
            <text x={ml - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8a8fa3">
              {curto(t)}
            </text>
          </g>
        ))}
        <line x1={ml} x2={W - mr} y1={y(0)} y2={y(0)} stroke="#8a8fa3" />
        {foco !== null && <line x1={x(foco)} x2={x(foco)} y1={mt} y2={mt + ph} stroke="#c9cddb" />}
        {series.map((s) => (
          <path
            key={s.nome}
            d={meses.map((m, k) => `${k ? 'L' : 'M'}${x(k)},${y(val(s, m))}`).join(' ')}
            fill="none"
            stroke={s.cor}
            strokeWidth={2}
            strokeDasharray={s.tracejada ? '5 4' : undefined}
          />
        ))}
        {foco !== null &&
          series.map((s) => <circle key={s.nome} cx={x(foco)} cy={y(val(s, meses[foco]))} r={4} fill={s.cor} stroke="#fff" strokeWidth={2} />)}
        {meses.map((m, k) =>
          k % passo === 0 || k === meses.length - 1 ? (
            <text key={m} x={x(k)} y={H - 6} textAnchor="middle" fontSize="11" fill="#8a8fa3">
              {rotuloMes(mesBase, m)}
            </text>
          ) : null,
        )}
        {meses.map((_, k) => (
          <rect key={`h${k}`} x={x(k) - pw / meses.length / 2} y={mt} width={pw / meses.length} height={ph} fill="transparent" onMouseEnter={() => setFoco(k)} />
        ))}
      </svg>
      <div className="grafico-dica">
        {foco !== null ? (
          <>
            <b>
              mês {meses[foco]} · {rotuloMes(mesBase, meses[foco])}
            </b>
            {series.map((s) => (
              <span key={s.nome}>
                {' '}
                · {s.nome}: <b>{moeda(val(s, meses[foco]))}</b>
              </span>
            ))}
          </>
        ) : (
          <span className="cinza">Passe o mouse sobre o gráfico para ver cada mês.</span>
        )}
      </div>
    </div>
  );
}
