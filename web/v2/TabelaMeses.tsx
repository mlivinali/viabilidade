import { useState } from 'react';
import type { MapaMensal } from '../../src/motor/tipos';
import { moeda, rotuloMes } from '../formato';
import { NumInput } from '../ui';

/**
 * Tabela de valores por mês (percentuais ou R$), no lugar das "fichas" de mês.
 * Cada linha mostra o mês do estudo junto com a data, o valor, o equivalente em R$ (quando há base)
 * e o acumulado. Rodapé com soma e o que falta para 100%. Atalhos: distribuir igual, copiar linha
 * para o mês seguinte e completar o que falta.
 */
export function TabelaMeses(p: {
  valor: MapaMensal;
  onChange: (v: MapaMensal) => void;
  mesBase: string;
  percentual?: boolean;
  /** Base em R$ para mostrar o valor de cada % (ex.: VGV da linha). */
  base?: number;
  /** Rótulo da coluna de valor. */
  rotulo?: string;
  /** Percentual que não precisa somar 100% (ex.: distratos, balões). */
  semMeta?: boolean;
}) {
  const linhas = Object.entries(p.valor)
    .map(([m, v]) => [Number(m), v] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const escala = p.percentual ? 100 : 1;
  const [de, setDe] = useState<number | undefined>(undefined);
  const [ate, setAte] = useState<number | undefined>(undefined);
  const [tot, setTot] = useState<number | undefined>(p.percentual ? 1 : undefined);
  const [todos, setTodos] = useState(false);

  const gravar = (novo: [number, number][]) => {
    const o: MapaMensal = {};
    for (const [m, v] of novo) if (m >= 1 && Number.isFinite(m)) o[m] = (o[m] ?? 0) + v;
    p.onChange(o);
  };
  const soma = linhas.reduce((a, [, v]) => a + v, 0);
  const falta = p.percentual ? 1 - soma : 0;
  const fechado = !p.percentual || !!p.semMeta || Math.abs(falta) < 1e-4;
  const fmt = (v: number) =>
    p.percentual ? `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` : moeda(v);
  const proximoMes = (linhas.at(-1)?.[0] ?? 0) + 1;
  const LIMITE = 14;
  const visiveis = todos || linhas.length <= LIMITE ? linhas : linhas.slice(0, LIMITE - 2);
  let acum = 0;

  return (
    <div className="tabmeses">
      <table>
        <thead>
          <tr>
            <th>Mês do estudo</th>
            <th>Data</th>
            <th className="dir">{p.rotulo ?? (p.percentual ? '%' : 'Valor (R$)')}</th>
            {p.percentual && p.base !== undefined && <th className="dir">Em R$</th>}
            <th className="dir">Acumulado</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {visiveis.map(([m, v], i) => {
            acum += v;
            return (
              <tr key={`${m}-${i}`}>
                <td>
                  <NumInput valor={m} largura={52} onChange={(n) => gravar(linhas.map((l, j) => (j === i ? [Math.round(n ?? 1), l[1]] : l)))} />
                </td>
                <td className="cinza">{p.mesBase ? rotuloMes(p.mesBase, m) : ''}</td>
                <td className="dir">
                  <NumInput
                    valor={v}
                    escala={escala}
                    casas={p.percentual ? 4 : 2}
                    largura={p.percentual ? 72 : 110}
                    onChange={(n) => gravar(linhas.map((l, j) => (j === i ? [l[0], n ?? 0] : l)))}
                  />
                </td>
                {p.percentual && p.base !== undefined && <td className="dir cinza">{moeda(v * p.base)}</td>}
                <td className="dir cinza">{fmt(acum)}</td>
                <td className="acoes">
                  <button
                    className="link-v2"
                    title="Copiar este valor para o mês seguinte"
                    onClick={() => gravar([...linhas.filter(([mm]) => mm !== m + 1), [m + 1, v]])}
                  >
                    copiar ↓
                  </button>
                  <button className="x" title="Remover este mês" onClick={() => gravar(linhas.filter((_, j) => j !== i))}>
                    ×
                  </button>
                </td>
              </tr>
            );
          })}
          {visiveis.length < linhas.length && (
            <tr>
              <td colSpan={6}>
                <button className="link-v2" onClick={() => setTodos(true)}>
                  mostrar os outros {linhas.length - visiveis.length} meses
                </button>
              </td>
            </tr>
          )}
          {!linhas.length && (
            <tr>
              <td colSpan={6} className="cinza">
                Nenhum mês lançado. Use “+ mês” ou “distribuir igual” abaixo.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>
              <b>Soma</b> <span className="cinza">({linhas.length} {linhas.length === 1 ? 'mês' : 'meses'})</span>
            </td>
            <td className={`dir ${fechado ? '' : 'alerta'}`}>
              <b>{fmt(soma)}</b>
            </td>
            {p.percentual && p.base !== undefined && <td className="dir">{moeda(soma * p.base)}</td>}
            <td colSpan={2} className={fechado ? 'cinza' : 'alerta'}>
              {p.percentual && !fechado && (
                <>
                  {falta > 0 ? `falta ${fmt(falta)}` : `passou ${fmt(-falta)}`}{' '}
                  {linhas.length > 0 && (
                    <button
                      className="link-v2"
                      title="Ajusta o último mês para a soma fechar em 100%"
                      onClick={() => gravar(linhas.map((l, j) => (j === linhas.length - 1 ? [l[0], l[1] + falta] : l)))}
                    >
                      ajustar no último mês
                    </button>
                  )}
                </>
              )}
              {p.percentual && !p.semMeta && fechado && linhas.length > 0 && 'fecha 100%'}
            </td>
          </tr>
        </tfoot>
      </table>
      <div className="tabmeses-acoes">
        <button className="botao leve" onClick={() => gravar([...linhas, [proximoMes, 0]])}>
          + mês {p.mesBase ? `(${rotuloMes(p.mesBase, proximoMes)})` : ''}
        </button>
        <span className="sep" />
        <span className="cinza">Distribuir igual:</span>
        <NumInput valor={tot} escala={escala} largura={80} onChange={setTot} vazioPermitido />
        <span className="cinza">{p.percentual ? '%' : 'R$'} do mês</span>
        <NumInput valor={de} largura={48} onChange={setDe} vazioPermitido />
        {de && p.mesBase ? <span className="cinza">({rotuloMes(p.mesBase, de)})</span> : null}
        <span className="cinza">ao</span>
        <NumInput valor={ate} largura={48} onChange={setAte} vazioPermitido />
        {ate && p.mesBase ? <span className="cinza">({rotuloMes(p.mesBase, ate)})</span> : null}
        <button
          className="botao leve"
          disabled={!de || !ate || ate < de || tot === undefined}
          title="Substitui os meses lançados por parcelas iguais no intervalo"
          onClick={() => {
            const n = ate! - de! + 1;
            const novo: [number, number][] = [];
            for (let m = de!; m <= ate!; m++) novo.push([m, tot! / n]);
            gravar(novo);
          }}
        >
          aplicar
        </button>
        {de && ate && ate >= de && tot !== undefined && (
          <span className="cinza">
            = {ate - de + 1} × {fmt(tot / (ate - de + 1))}
          </span>
        )}
      </div>
    </div>
  );
}
