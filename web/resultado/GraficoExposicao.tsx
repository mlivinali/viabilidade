import { useState } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import { moeda, rotuloMes } from '../formato';

const SERIES = [
  { chave: 'exposicaoOperacionalAcum' as const, nome: 'Operacional (com banco)', cor: 'var(--serie-1)' },
  { chave: 'exposicaoTotalAcum' as const, nome: 'Total (com investidores)', cor: 'var(--serie-2)' },
];

/** Caixa acumulado ao longo do tempo: duas linhas, eixo único, linha do zero destacada. */
export function GraficoExposicao({ r, mesBase }: { r: Resultado; mesBase: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 900, H = 280, ml = 84, mr = 150, mt = 16, mb = 28;
  const n = r.fluxo.meses;
  const valores = SERIES.flatMap((s) => r.fluxo[s.chave]);
  const min = Math.min(0, ...valores), max = Math.max(0, ...valores);
  const pad = (max - min) * 0.06 || 1;
  const y0 = min - pad, y1 = max + pad;
  const x = (m: number) => ml + ((m - 1) / Math.max(1, n - 1)) * (W - ml - mr);
  const y = (v: number) => mt + (1 - (v - y0) / (y1 - y0)) * (H - mt - mb);
  const passo = (() => {
    const bruto = (y1 - y0) / 5;
    const p10 = 10 ** Math.floor(Math.log10(bruto));
    return [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= bruto)!;
  })();
  const ticks: number[] = [];
  for (let v = Math.ceil(y0 / passo) * passo; v <= y1; v += passo) ticks.push(v);
  const meses = Array.from({ length: n }, (_, i) => i + 1);
  const ticksX = meses.filter((m) => m === 1 || m % 12 === 0);
  // Rótulos diretos no fim das linhas, afastados se colidirem.
  const fins = SERIES.map((s) => ({ ...s, yv: y(r.fluxo[s.chave][n - 1]) }));
  if (Math.abs(fins[0].yv - fins[1].yv) < 16) {
    const meio = (fins[0].yv + fins[1].yv) / 2, cima = fins[0].yv <= fins[1].yv ? 0 : 1;
    fins[cima].yv = meio - 8;
    fins[1 - cima].yv = meio + 8;
  }
  return (
    <figure className="grafico">
      <figcaption>
        Caixa acumulado (R$)
        <span className="legenda">
          {SERIES.map((s) => (
            <span key={s.chave}>
              <i style={{ background: s.cor }} />
              {s.nome}
            </span>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Caixa acumulado operacional e total, mês a mês" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={ml} x2={W - mr} y1={y(t)} y2={y(t)} className={Math.abs(t) < 1e-9 ? 'eixo-zero' : 'grade-linha'} />
            <text x={ml - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {(t / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi
            </text>
          </g>
        ))}
        {ticksX.map((m) => (
          <text key={m} x={x(m)} y={H - 8} textAnchor="middle" className="tick">
            {rotuloMes(mesBase, m)}
          </text>
        ))}
        {SERIES.map((s) => (
          <polyline
            key={s.chave}
            fill="none"
            stroke={s.cor}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={r.fluxo[s.chave].map((v, i) => `${x(i + 1)},${y(v)}`).join(' ')}
          />
        ))}
        {fins.map((s) => (
          <text key={s.chave} x={W - mr + 8} y={s.yv + 4} className="rotulo-serie">
            {s.nome.split(' (')[0]}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={mt} y2={H - mb} className="cursor" />
            {SERIES.map((s) => (
              <circle key={s.chave} cx={x(hover)} cy={y(r.fluxo[s.chave][hover - 1])} r={4.5} fill={s.cor} stroke="var(--superficie)" strokeWidth={2} />
            ))}
          </g>
        )}
        {meses.map((m) => (
          <rect
            key={m}
            x={x(m) - (W - ml - mr) / Math.max(1, n - 1) / 2}
            width={(W - ml - mr) / Math.max(1, n - 1)}
            y={mt}
            height={H - mt - mb}
            fill="transparent"
            onMouseEnter={() => setHover(m)}
          />
        ))}
      </svg>
      {hover !== null && (
        <div className="dica" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>
            Mês {hover} · {rotuloMes(mesBase, hover)}
          </b>
          {SERIES.map((s) => (
            <div key={s.chave}>
              <i style={{ background: s.cor }} />
              {s.nome}: {moeda(r.fluxo[s.chave][hover - 1])}
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
