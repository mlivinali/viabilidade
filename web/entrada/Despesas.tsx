import type { BaseVgv, ComissaoExtra, TaxaIncorporacao } from '../../src/motor/tipos';
import { moeda } from '../formato';
import { Campo, Escolha, Grade, Lista, Num, NumInput, Pct, Secao, Texto } from '../ui';
import { TabelaMeses } from '../v2/TabelaMeses';
import type { PropsAba } from './comum';

const bases: [BaseVgv, string][] = [
  ['VGV_BRUTO', 'VGV bruto'],
  ['VGV_LIQUIDO', 'VGV líquido (sem permuta)'],
];

export function Despesas({ e, set, r }: PropsAba) {
  const d0 = e.despesas;
  const sd = (f: (x: typeof d0) => void) => set((d) => f(d.despesas));
  const ti = d0.taxaIncorporacao;
  const setTi = (t: TaxaIncorporacao) => sd((x) => void (x.taxaIncorporacao = t));
  return (
    <>
      <Secao titulo="Marketing">
        <Grade>
          <Pct rotulo="Marketing" valor={d0.marketingPct} onChange={(v) => sd((x) => void (x.marketingPct = v))} />
          <Escolha rotulo="Base" valor={d0.marketingBase} opcoes={bases} onChange={(v) => sd((x) => void (x.marketingBase = v))} />
          {r && (
            <Campo rotulo="Verba total">
              <span className="valor">{moeda(r.dre.marketing)}</span>
            </Campo>
          )}
        </Grade>
        <Campo rotulo="Distribuição da verba (deve somar 100%)">
          <TabelaMeses valor={d0.marketingDistribuicao} percentual mesBase={e.mesBase} onChange={(m) => sd((x) => void (x.marketingDistribuicao = m))} />
        </Campo>
      </Secao>

      <Secao titulo="Comissões de venda">
        <Grade>
          <Pct rotulo="Comissão geral" dica="Sobre a receita recebida no mês. Use 0 se a comissão estiver nos planos ou abaixo." valor={d0.comissaoPct} onChange={(v) => sd((x) => void (x.comissaoPct = v))} />
        </Grade>
        <Lista
          itens={d0.comissoesExtras ?? []}
          onChange={(v) => sd((x) => void (x.comissoesExtras = v))}
          novo={(): ComissaoExtra => ({ nome: 'Comissão', forma: 'VSO', pct: 0 })}
          rotuloNovo="comissão"
          render={(c, setC) => (
            <>
              <Grade>
                <Texto rotulo="Nome" valor={c.nome} onChange={(v) => setC({ ...c, nome: v })} />
                <Escolha
                  rotulo="Forma"
                  valor={c.forma}
                  opcoes={[
                    ['VSO', 'Sobre a venda, no mês da venda'],
                    ['INTEGRAL', 'Sobre a venda, com defasagem'],
                    ['PARCIAL', 'Sobre o recebimento'],
                    ['LIVRE', 'Valores livres (R$)'],
                  ]}
                  onChange={(f) =>
                    setC(
                      f === 'LIVRE'
                        ? { nome: c.nome, forma: 'LIVRE', lancamentos: {} }
                        : f === 'INTEGRAL'
                          ? { nome: c.nome, forma: 'INTEGRAL', pct: 'pct' in c ? c.pct : 0, deslocamentoMeses: 1 }
                          : { nome: c.nome, forma: f, pct: 'pct' in c ? c.pct : 0 },
                    )
                  }
                />
                {'pct' in c && <Pct rotulo="Percentual" valor={c.pct} onChange={(v) => setC({ ...c, pct: v })} />}
                {c.forma === 'INTEGRAL' && <Num rotulo="Defasagem" sufixo="meses" valor={c.deslocamentoMeses} onChange={(v) => setC({ ...c, deslocamentoMeses: v })} />}
              </Grade>
              {c.forma === 'LIVRE' && <TabelaMeses valor={c.lancamentos} mesBase={e.mesBase} onChange={(m) => setC({ ...c, lancamentos: m })} />}
              {r?.despesas.comissaoPorOrigem[c.nome] !== undefined && <p className="resumo">Total {moeda(r.despesas.comissaoPorOrigem[c.nome])}</p>}
            </>
          )}
        />
      </Secao>

      <Secao titulo="Taxa de incorporação">
        <Grade>
          <Pct rotulo="Taxa" valor={ti.pct} onChange={(v) => setTi({ ...ti, pct: v })} />
          <Escolha rotulo="Base" valor={ti.base} opcoes={bases} onChange={(v) => setTi({ ...ti, base: v })} />
          <Escolha
            rotulo="Lançamento"
            valor={ti.forma ?? 'LINEAR'}
            opcoes={[
              ['LINEAR', 'Linear entre os meses'],
              ['PCT_RECEITA', 'Proporcional à receita'],
              ['VERBAS', 'Por verbas (escritório, mentoria…)'],
            ]}
            onChange={(v) => setTi({ ...ti, forma: v, verbas: v === 'VERBAS' ? (ti.verbas ?? []) : ti.verbas })}
          />
          <Num rotulo="Mês inicial" valor={ti.mesInicio} onChange={(v) => setTi({ ...ti, mesInicio: v })} />
          <Num rotulo="Mês final" valor={ti.mesFim} onChange={(v) => setTi({ ...ti, mesFim: v })} />
          {r && (
            <Campo rotulo="Previsto / lançado">
              <span className="valor">
                {moeda(r.despesas.taxaIncorporacaoTotal)}
                {r.despesas.taxaIncorporacaoEstouro > 0 && <span className="alerta"> · estouro {moeda(r.despesas.taxaIncorporacaoEstouro)}</span>}
              </span>
            </Campo>
          )}
        </Grade>
        {(ti.forma ?? 'LINEAR') === 'VERBAS' && (
          <>
            <p className="nota">As verbas são lançadas no próprio cronograma; o que sobrar do previsto é distribuído linearmente entre o mês inicial e o final.</p>
            <table className="tabela">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Valor total (R$)</th>
                  <th>Mês inicial</th>
                  <th>Parcelas</th>
                  <th className="dir">Por mês</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(ti.verbas ?? []).map((v, i) => {
                  const setV = (n: typeof v) => setTi({ ...ti, verbas: (ti.verbas ?? []).map((x, j) => (j === i ? n : x)) });
                  return (
                    <tr key={i}>
                      <td>
                        <input value={v.nome} style={{ width: 300 }} onChange={(ev) => setV({ ...v, nome: ev.target.value })} />
                      </td>
                      <td>
                        <NumInput valor={v.valor} casas={2} onChange={(n) => setV({ ...v, valor: n ?? 0 })} />
                      </td>
                      <td>
                        <NumInput valor={v.mesInicio} largura={56} onChange={(n) => setV({ ...v, mesInicio: n ?? 1 })} />
                      </td>
                      <td>
                        <NumInput valor={v.nParcelas} largura={56} onChange={(n) => setV({ ...v, nParcelas: n ?? 1 })} />
                      </td>
                      <td className="dir cinza">{moeda(v.valor / Math.max(1, v.nParcelas))}</td>
                      <td>
                        <button className="x" onClick={() => setTi({ ...ti, verbas: (ti.verbas ?? []).filter((_, j) => j !== i) })}>
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <button className="botao leve" onClick={() => setTi({ ...ti, verbas: [...(ti.verbas ?? []), { nome: 'Verba', valor: 0, mesInicio: ti.mesInicio, nParcelas: 1 }] })}>
                      + verba
                    </button>
                  </td>
                  <td className="dir">{moeda((ti.verbas ?? []).reduce((a, v) => a + v.valor, 0))}</td>
                  <td colSpan={4}></td>
                </tr>
              </tfoot>
            </table>
          </>
        )}
      </Secao>

      <Secao titulo="Impostos" nota="Todos incidem sobre a receita recebida no mês. RECEITA entra nos custos; LUCRO entra depois do lucro operacional.">
        <Lista
          itens={e.impostos}
          onChange={(v) => set((d) => void (d.impostos = v))}
          novo={() => ({ nome: 'Imposto', aliquota: 0, grupo: 'RECEITA' as const })}
          rotuloNovo="imposto"
          render={(i, setI) => (
            <Grade>
              <Texto rotulo="Nome" valor={i.nome} onChange={(v) => setI({ ...i, nome: v })} />
              <Pct rotulo="Alíquota" valor={i.aliquota} onChange={(v) => setI({ ...i, aliquota: v })} />
              <Escolha
                rotulo="Grupo"
                valor={i.grupo}
                opcoes={[
                  ['RECEITA', 'Sobre a receita (custo)'],
                  ['LUCRO', 'Depois do lucro operacional'],
                ]}
                onChange={(v) => setI({ ...i, grupo: v })}
              />
            </Grade>
          )}
        />
      </Secao>
    </>
  );
}
