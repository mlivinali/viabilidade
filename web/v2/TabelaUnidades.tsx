import { useMemo } from 'react';
import type { Estudo } from '../../src/motor/tipos';
import { tabelaVendas } from '../../src/motor/tabela';
import { decimal, moeda, pct } from '../formato';
import { NumInput } from '../ui';

type Ajuste = NonNullable<Estudo['tabelaVendas']>['unidades'][number];

/**
 * Tabela de vendas unidade a unidade. Os ajustes ficam em `estudo.tabelaVendas.unidades`, em ordem dentro de cada
 * tipologia (o motor associa o 1º ajuste de uma tipologia à 1ª unidade dela, e assim por diante).
 */
export function TabelaUnidades({ e, set }: { e: Estudo; set: (fn: (x: Estudo) => void) => void }) {
  const t = useMemo(() => {
    try {
      return tabelaVendas(e);
    } catch {
      return null;
    }
  }, [e]);
  if (!t) return null;

  const mudar = (tipologiaId: string, ordem: number, campo: Partial<Ajuste>) =>
    set((x) => {
      const todos = x.tabelaVendas?.unidades ?? [];
      const daTipo = todos.filter((u) => u.tipologiaId === tipologiaId);
      while (daTipo.length < ordem) daTipo.push({ tipologiaId });
      daTipo[ordem - 1] = { ...daTipo[ordem - 1], ...campo };
      // Remove campos vazios e corta ajustes sem efeito no fim da lista.
      for (const u of daTipo) for (const k of Object.keys(u) as (keyof Ajuste)[]) if (u[k] === undefined || u[k] === '') delete u[k];
      while (daTipo.length && Object.keys(daTipo[daTipo.length - 1]).length === 1) daTipo.pop();
      const outros = todos.filter((u) => u.tipologiaId !== tipologiaId);
      const unidades = [...outros, ...daTipo];
      x.tabelaVendas = unidades.length ? { unidades } : undefined;
    });

  const ajustadas = t.unidades.filter((u) => u.precoSugerido !== u.precoTabela).length;
  const margemMedia = t.vgvSugerido > 0 ? t.unidades.reduce((a, u) => a + (u.precoSugerido - u.custoRateado), 0) / t.vgvSugerido : 0;

  return (
    <>
      <div className="indicadores-linha" style={{ marginTop: 0, marginBottom: 10 }}>
        <span>
          VGV de tabela: <b>{moeda(t.vgvTabela)}</b>
        </span>
        <span>
          VGV com ajustes: <b>{moeda(t.vgvSugerido)}</b>
        </span>
        <span>
          Diferença: <b className={t.diferenca < 0 ? 'neg' : ''}>{moeda(t.diferenca)}</b>
        </span>
        <span>
          Unidades ajustadas: <b>{ajustadas}</b> de {t.unidades.length}
        </span>
        <span>
          Margem média por unidade: <b>{pct(margemMedia, 1)}</b>
        </span>
      </div>
      <details className="detalhe-conf">
        <summary>ver e ajustar as {t.unidades.length} unidades</summary>
        <div className="rolagem-x">
          <table className="tabela-v2 tabela-unidades">
            <thead>
              <tr>
                <th>Unidade</th>
                <th className="dir">Área (m²)</th>
                <th className="dir">Preço de tabela</th>
                <th className="dir">Ajuste (%)</th>
                <th className="dir">Preço fixo (R$)</th>
                <th className="dir">Preço da unidade</th>
                <th className="dir">Custo rateado</th>
                <th className="dir">Margem</th>
              </tr>
            </thead>
            <tbody>
              {t.unidades.map((u, k) => {
                const novoGrupo = k === 0 || t.unidades[k - 1].tipologiaId !== u.tipologiaId;
                const aj = (e.tabelaVendas?.unidades ?? []).filter((a) => a.tipologiaId === u.tipologiaId)[u.ordem - 1];
                return (
                  <tr key={`${u.tipologiaId}-${u.ordem}`} className={novoGrupo && k > 0 ? 'separa-leve' : ''}>
                    <td>
                      <input
                        value={aj?.nome ?? ''}
                        placeholder={u.nome}
                        onChange={(ev) => mudar(u.tipologiaId, u.ordem, { nome: ev.target.value || undefined })}
                        style={{ width: 220 }}
                      />
                    </td>
                    <td className="dir">{decimal(u.areaPrivativa)}</td>
                    <td className="dir">{moeda(u.precoTabela)}</td>
                    <td className="dir">
                      <NumInput valor={aj?.ajustePct} escala={100} casas={2} largura={70} vazioPermitido onChange={(v) => mudar(u.tipologiaId, u.ordem, { ajustePct: v })} />
                    </td>
                    <td className="dir">
                      <NumInput valor={aj?.precoManual} casas={2} largura={120} agrupar vazioPermitido onChange={(v) => mudar(u.tipologiaId, u.ordem, { precoManual: v })} />
                    </td>
                    <td className="dir">
                      <b>{moeda(u.precoSugerido)}</b>
                      <div className="cinza">{moeda(u.areaPrivativa ? u.precoSugerido / u.areaPrivativa : 0)}/m²</div>
                    </td>
                    <td className="dir">{moeda(u.custoRateado)}</td>
                    <td className={`dir ${u.margemUnidade < 0 ? 'neg' : ''}`}>{pct(u.margemUnidade, 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
      <p className="nota">
        Ajuste (%) muda o preço de tabela da unidade (ex.: +3% para andar alto, −2% para vista ruim); o preço fixo, se preenchido, vale no lugar do
        ajuste. Custo rateado = todos os custos, despesas e impostos do estudo divididos pela área privativa e multiplicados pela área da unidade.
        Esta tabela serve para montar a tabela de vendas: <b>ela não altera o VGV do estudo</b>, que continua vindo do preço por m² de cada tipologia.
      </p>
    </>
  );
}
