import type { LinhaComparacao } from '../../src/motor/comparar';
import { inteiro, moeda, pct, rotuloMes } from '../formato';

const ROT = { VIAVEL: 'viável', VIAVEL_COM_PENDENCIAS: 'viável, critérios a definir', INVIAVEL: 'não viável' } as const;

const PP = new Set(['Margem', 'TIR modificada (a.a.)', 'Lucro ÷ exposição']);

type Linha = [string, (x: LinhaComparacao) => number | null, (v: number) => string, 'maior' | 'menor' | null];

/** Indicadores das versões lado a lado; a primeira coluna é a referência das diferenças. */
export function ComparacaoVersoes({ linhas, mesBase }: { linhas: LinhaComparacao[]; mesBase: string }) {
  const L: Linha[] = [
    ['VGV bruto', (x) => x.vgvBruto, moeda, 'maior'],
    ['Unidades', (x) => x.unidades, inteiro, null],
    ['Lucro', (x) => x.lucro, moeda, 'maior'],
    ['Margem', (x) => x.margem, (v) => pct(v, 1), 'maior'],
    ['VPL', (x) => x.vpl, moeda, 'maior'],
    ['TIR modificada (a.a.)', (x) => x.mirrAa, (v) => pct(v, 1), 'maior'],
    ['Exposição máxima', (x) => Math.abs(x.exposicaoMaxima), moeda, 'menor'],
    ['Lucro ÷ exposição', (x) => x.retornoSobreExposicao, (v) => pct(v, 1), 'maior'],
    ['Payback', (x) => x.paybackDefinitivo, (v) => rotuloMes(mesBase, v), 'menor'],
    ['Impostos', (x) => x.impostos, moeda, 'menor'],
    ['Pendências', (x) => x.ressalvasImpeditivas, inteiro, 'menor'],
  ];
  const ref = linhas[0];
  return (
    <div className="rolagem-x">
      <table className="tabela-v2 comparacao-versoes">
        <thead>
          <tr>
            <th />
            {linhas.map((x, k) => (
              <th key={k} className="dir">
                {x.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {L.map(([nome, f, fmt, melhor]) => (
            <tr key={nome}>
              <td>{nome}</td>
              {linhas.map((x, k) => {
                const v = f(x);
                const v0 = f(ref);
                const d = k > 0 && v !== null && v0 !== null ? v - v0 : null;
                const bom = d === null || Math.abs(d) < 1e-9 || !melhor ? null : (d > 0) === (melhor === 'maior');
                return (
                  <td key={k} className="dir">
                    {v === null ? '—' : fmt(v)}
                    {d !== null && Math.abs(d) >= 1e-9 && nome !== 'Payback' && (
                      <div className={`dif ${bom === null ? '' : bom ? 'bom' : 'ruim'}`}>
                        {d > 0 ? '+' : '−'}
                        {PP.has(nome) ? `${(Math.abs(d) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} p.p.` : fmt(Math.abs(d))}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td>Conclusão</td>
            {linhas.map((x, k) => (
              <td key={k} className="dir">
                {ROT[x.classificacao]}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="nota">Diferenças em relação à primeira coluna. Verde = melhor, vermelho = pior. Todas as versões são recalculadas com o motor atual.</p>
    </div>
  );
}
