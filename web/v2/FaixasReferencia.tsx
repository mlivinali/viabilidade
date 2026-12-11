import type { Resultado } from '../../src/motor/calcular';
import type { Estudo, FaixasReferencia } from '../../src/motor/tipos';
import { moeda, pct } from '../formato';
import { NumInput } from '../ui';

type Campo = { rotulo: string; indicador: string; explica: string; min?: keyof FaixasReferencia; max?: keyof FaixasReferencia; moeda?: boolean };

const CAMPOS: Campo[] = [
  { rotulo: 'Terreno ÷ VGV bruto', indicador: 'Terreno ÷ VGV bruto', explica: 'Custo total do terreno (dinheiro, custos e permutas) sobre o VGV bruto.', max: 'terrenoPctVgvMax' },
  { rotulo: 'Obra ÷ VGV líquido', indicador: 'Obra ÷ VGV líquido', explica: 'Custo da obra sobre o VGV que sobra para vender.', max: 'obraPctVgvMax' },
  { rotulo: 'Margem sobre a receita', indicador: 'Margem sobre a receita', explica: 'Lucro líquido ÷ receita líquida.', min: 'margemMin' },
  { rotulo: 'Eficiência do produto', indicador: 'Eficiência do produto', explica: 'Área privativa ÷ área equivalente.', min: 'eficienciaMin', max: 'eficienciaMax' },
  { rotulo: 'Ticket médio', indicador: 'Ticket médio', explica: 'VGV bruto ÷ unidades.', min: 'ticketMin', max: 'ticketMax', moeda: true },
];

/** Faixas próprias da empresa, editáveis no estudo, comparadas com os números do estudo. */
export function FaixasDeReferencia({ e, set, r }: { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado }) {
  const fx = e.referencias ?? {};
  const mudar = (k: keyof FaixasReferencia, v: number | undefined) =>
    set((d) => {
      const n = { ...(d.referencias ?? {}), [k]: v };
      if (v === undefined) delete (n as Record<string, unknown>)[k];
      d.referencias = Object.keys(n).length ? n : undefined;
    });
  const valorAtual = (c: Campo): number | undefined => {
    const item = r.referencias.find((x) => x.indicador === c.indicador);
    if (item) return item.valor;
    // Sem faixa preenchida o motor não compara; calcula aqui só para mostrar.
    if (c.indicador === 'Terreno ÷ VGV bruto')
      return r.mix.vgvBruto ? (r.terreno.custoCaixa + r.mix.vgvPermuta + r.fluxo.permutaFinanceira.reduce((a, x) => a + x, 0)) / r.mix.vgvBruto : undefined;
    if (c.indicador === 'Margem sobre a receita') return r.dre.margemReceita;
    if (c.indicador === 'Eficiência do produto') return r.obra.eficienciaProduto;
    if (c.indicador === 'Ticket médio') return r.mix.unidades ? r.mix.vgvBruto / r.mix.unidades : undefined;
    if (c.indicador === 'Obra ÷ VGV líquido') return r.mix.vgvLiquido ? r.dre.obra / r.mix.vgvLiquido : undefined;
    return undefined;
  };
  const fmt = (c: Campo, v: number | undefined) => (v === undefined ? '—' : c.moeda ? moeda(v) : pct(v, 1));
  const entrada = (c: Campo, k?: keyof FaixasReferencia) =>
    k ? (
      <NumInput valor={fx[k] as number | undefined} escala={c.moeda ? 1 : 100} agrupar={c.moeda} vazioPermitido largura={c.moeda ? 110 : 70} onChange={(v) => mudar(k, v)} />
    ) : (
      <span className="cinza">—</span>
    );
  return (
    <>
      <div className="linha-campos" style={{ marginBottom: 10, maxWidth: 520 }}>
        <span>Nome do conjunto de faixas</span>
        <input value={fx.nome ?? ''} placeholder="ex.: Neocub, residencial médio padrão" onChange={(ev) => mudar('nome', (ev.target.value || undefined) as never)} />
      </div>
      <table className="tabela-v2" style={{ maxWidth: 1000 }}>
        <thead>
          <tr>
            <th>Indicador</th>
            <th className="dir">Mínimo</th>
            <th className="dir">Máximo</th>
            <th className="dir">Neste estudo</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {CAMPOS.map((c) => {
            const item = r.referencias.find((x) => x.indicador === c.indicador);
            return (
              <tr key={c.indicador}>
                <td>
                  <b>{c.rotulo}</b>
                  <div className="como">{c.explica}</div>
                </td>
                <td className="dir">{entrada(c, c.min)}</td>
                <td className="dir">{entrada(c, c.max)}</td>
                <td className="dir">{fmt(c, item?.valor ?? valorAtual(c))}</td>
                <td>
                  {item ? (
                    <span className={`criterio-status ${item.dentro ? 'ok' : 'nao'}`}>{item.dentro ? '✓ dentro da faixa' : '✕ fora da faixa'}</span>
                  ) : (
                    <span className="criterio-status neutro">sem faixa</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="nota">
        As faixas são da empresa, não do sistema: preencha com os limites que a Neocub aceita. Fora da faixa vira observação no estudo, sem impedir a conclusão.
        Em branco, o indicador não é comparado. Limites em %, exceto o ticket médio, em R$.
      </p>
    </>
  );
}
