import { useState } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, rotuloMes } from '../formato';

const SERIES = [
  { chave: 'exposicaoOperacionalAcum' as const, nome: 'Sem investidores', cor: 'var(--serie-azul)' },
  { chave: 'exposicaoTotalAcum' as const, nome: 'Com investidores', cor: 'var(--serie-terracota)' },
];

/**
 * Caixa acumulado mês a mês, com os marcos da obra e o pior mês.
 * Um eixo só; a linha do zero é a referência de leitura (abaixo dela, dinheiro a pôr).
 */
export function GraficoCaixa({ r, e }: { r: Resultado; e: Estudo }) {
  const [hover, setHover] = useState<number | null>(null);
  const temInvestidor = r.fluxo.investidorAporte.some((x) => Math.abs(x) > 0.5);
  const series = temInvestidor ? SERIES : [{ ...SERIES[1], nome: 'Caixa acumulado' }];
  const W = 960, H = 320, ml = 64, mr = 132, mt = 44, mb = 30;
  const n = r.fluxo.meses;
  const valores = series.flatMap((s) => r.fluxo[s.chave]);
  const min = Math.min(0, ...valores), max = Math.max(0, ...valores);
  const pad = (max - min) * 0.08 || 1;
  const y0 = min - pad, y1 = max + pad;
  const larg = W - ml - mr;
  const x = (m: number) => ml + ((m - 1) / Math.max(1, n - 1)) * larg;
  const y = (v: number) => mt + (1 - (v - y0) / (y1 - y0)) * (H - mt - mb);
  const passo = (() => {
    const bruto = (y1 - y0) / 5;
    const p10 = 10 ** Math.floor(Math.log10(bruto));
    return [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= bruto)!;
  })();
  const ticks: number[] = [];
  for (let v = Math.ceil(y0 / passo) * passo; v <= y1; v += passo) ticks.push(v);
  const meses = Array.from({ length: n }, (_, i) => i + 1);
  const ticksX = meses.filter((m) => m === 1 || (m - 1) % 12 === 0);
  const inicioObra = e.obra.mesInicio;
  const fimObra = r.obra.mesFim;
  const pior = r.indicadores.mesExposicaoMaxima;
  const lanc = r.vendas.vendasLiquidas.findIndex((v) => v > 0.5) + 1;
  const aporte = r.fluxo.investidorAporte.findIndex((v) => Math.abs(v) > 0.5) + 1;
  const marcos = [
    ...(lanc > 0 ? [{ mes: lanc, rotulo: `1ª venda · ${rotuloMes(e.mesBase, lanc)}` }] : []),
    ...(aporte > 0 ? [{ mes: aporte, rotulo: `1º aporte · ${rotuloMes(e.mesBase, aporte)}` }] : []),
    { mes: inicioObra, rotulo: `início da obra · ${rotuloMes(e.mesBase, inicioObra)}` },
    { mes: fimObra, rotulo: `entrega · ${rotuloMes(e.mesBase, fimObra)}` },
    ...(r.indicadores.paybackDefinitivo ? [{ mes: r.indicadores.paybackDefinitivo, rotulo: `payback · ${rotuloMes(e.mesBase, r.indicadores.paybackDefinitivo)}` }] : []),
  ]
    .filter((m) => m.mes >= 1 && m.mes <= n)
    .sort((a, b) => a.mes - b.mes);
  const principal = series[series.length - 1];
  const fins = series.map((s) => ({ ...s, yv: y(r.fluxo[s.chave][n - 1]) }));
  if (fins.length === 2 && Math.abs(fins[0].yv - fins[1].yv) < 16) {
    const meio = (fins[0].yv + fins[1].yv) / 2, cima = fins[0].yv <= fins[1].yv ? 0 : 1;
    fins[cima].yv = meio - 8;
    fins[1 - cima].yv = meio + 8;
  }
  return (
    <figure className="grafico-v2">
      {series.length > 1 && (
        <div className="legenda-v2">
          {series.map((s) => (
            <span key={s.chave}>
              <i style={{ background: s.cor }} />
              {s.nome}
            </span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Caixa acumulado mês a mês" onMouseLeave={() => setHover(null)}>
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
            {rotuloMes(e.mesBase, m)}
          </text>
        ))}
        {marcos.map((m, k) => (
          <g key={m.rotulo}>
            <line x1={x(m.mes)} x2={x(m.mes)} y1={k % 2 ? mt - 4 : mt - 20} y2={H - mb} className="marco" />
            <text x={x(m.mes) + (x(m.mes) > W - mr - 80 ? -4 : 4)} y={k % 2 ? mt - 8 : mt - 24} className="marco-rotulo" textAnchor={x(m.mes) > W - mr - 80 ? 'end' : 'start'}>
              {m.rotulo}
            </text>
          </g>
        ))}
        {series.map((s) => (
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
        {pior >= 1 && (
          <g>
            <circle cx={x(pior)} cy={y(r.fluxo[principal.chave][pior - 1])} r={5} fill={principal.cor} stroke="var(--superficie)" strokeWidth={2} />
            <text x={x(pior)} y={y(r.fluxo[principal.chave][pior - 1]) + 20} textAnchor="middle" className="pior-rotulo">
              pior mês: {moeda(Math.abs(r.fluxo[principal.chave][pior - 1]))} negativo
            </text>
          </g>
        )}
        {fins.map((s) => (
          <text key={s.chave} x={W - mr + 8} y={s.yv + 4} className="rotulo-serie">
            {s.nome}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={mt} y2={H - mb} className="cursor" />
            {series.map((s) => (
              <circle key={s.chave} cx={x(hover)} cy={y(r.fluxo[s.chave][hover - 1])} r={4.5} fill={s.cor} stroke="var(--superficie)" strokeWidth={2} />
            ))}
          </g>
        )}
        {meses.map((m) => (
          <rect key={m} x={x(m) - larg / Math.max(1, n - 1) / 2} width={larg / Math.max(1, n - 1)} y={mt} height={H - mt - mb} fill="transparent" onMouseEnter={() => setHover(m)} />
        ))}
      </svg>
      {hover !== null && (
        <div className="dica" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>
            Mês {hover} · {rotuloMes(e.mesBase, hover)}
          </b>
          {series.map((s) => (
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
