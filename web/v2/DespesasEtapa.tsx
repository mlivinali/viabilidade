import type { Resultado } from '../../src/motor/calcular';
import { soma } from '../../src/motor/vetor';
import type { BaseVgv, ComissaoExtra, Despesas, Estudo, TaxaIncorporacao, Tributacao } from '../../src/motor/tipos';
import { moeda, pct, rotuloMes } from '../formato';
import { NumInput } from '../ui';
import { ETAPAS, type IdEtapa } from './etapas';
import { Bloco, CabecalhoEtapa, CampoV2, ComoFunciona, Conferencia, GradeCampos, RessalvasDaEtapa, rotuloMesLongo, Segmentado } from './moldura';
import { TabelaMeses } from './TabelaMeses';

type Props = { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null; ir: (id: IdEtapa) => void };

const ROTULO_BASE: Record<BaseVgv, string> = { VGV_BRUTO: 'VGV bruto', VGV_LIQUIDO: 'VGV líquido (sem permuta)' };

export function DespesasEtapa({ e, set, r, ir }: Props) {
  const etapa = ETAPAS.find((x) => x.id === 'despesas')!;
  const d0 = e.despesas;
  const sd = (f: (x: Despesas) => void) => set((d) => void f(d.despesas));
  const ti = d0.taxaIncorporacao;
  const setTi = (f: (t: TaxaIncorporacao) => void) => sd((x) => void f(x.taxaIncorporacao));
  const base = (b: BaseVgv) => (r ? (b === 'VGV_BRUTO' ? r.mix.vgvBruto : r.mix.vgvLiquido) : 0);
  const vendas = r ? soma(r.vendas.vendasLiquidas) : 0;
  const receita = r ? soma(r.vendas.receita) : 0;
  const comissaoTotal = r ? soma(r.despesas.comissao) : 0;
  const mkt = r ? r.despesas.marketingTotal : 0;
  const tiTotal = r ? soma(r.despesas.taxaIncorporacao) : 0;
  const impRec = r ? soma(r.fluxo.impostosReceita) : 0;
  const impLuc = r ? soma(r.fluxo.impostosLucro) : 0;
  const aliqTotal = e.impostos.reduce((a, i) => a + i.aliquota, 0);
  const tb = e.tributacao;
  const setTb = (f: (t: Tributacao) => void) => set((d) => void f((d.tributacao ??= { regime: 'RET', patrimonioAfetacao: true })));
  const linhasComComissao = r ? r.vendas.linhas.filter((l) => l.plano.comissao?.pct) : [];

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="despesas" />
      <ComoFunciona>
        <p>
          Depois de construir, é preciso vender e pagar impostos. Esta página reúne quatro grupos: <b>marketing</b> (verba de lançamento e vendas),{' '}
          <b>comissões</b> de corretagem, <b>taxa de incorporação</b> (remuneração da incorporadora pelo trabalho de incorporar) e <b>impostos</b> sobre a receita.
        </p>
        <p>
          Marketing e taxa de incorporação são percentuais do VGV distribuídos no tempo. Comissões e impostos acompanham as vendas e o recebimento, então mudam
          quando muda a página Vendas. Todos os impostos incidem sobre a receita recebida no mês.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="Marketing" subtitulo="Verba de lançamento, estande, mídia e material de vendas.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Verba" dica="% do VGV" calculado={`= ${moeda(mkt)}`}>
            <NumInput valor={d0.marketingPct} escala={100} onChange={(v) => sd((x) => void (x.marketingPct = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Sobre" calculado={`base ${moeda(base(d0.marketingBase))}`}>
            <select value={d0.marketingBase} onChange={(ev) => sd((x) => void (x.marketingBase = ev.target.value as BaseVgv))}>
              {Object.entries(ROTULO_BASE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </CampoV2>
        </GradeCampos>
        <div className="subtitulo-grade">Quando a verba é gasta (precisa somar 100%)</div>
        <TabelaMeses
          valor={d0.marketingDistribuicao}
          percentual
          base={mkt}
          rotulo="% da verba"
          mesBase={e.mesBase}
          onChange={(m) => sd((x) => void (x.marketingDistribuicao = m))}
        />
      </Bloco>

      <Bloco n={2} titulo="Comissões de venda" subtitulo="Corretagem e premiações. Podem vir de três lugares; o quadro abaixo soma todas.">
        <GradeCampos colunas={4}>
          <CampoV2
            rotulo="Comissão geral"
            dica="% do recebido"
            ajuda="Sobre a receita recebida no mês, como na planilha original. Deixe 0 se a comissão estiver nos planos de pagamento ou nas comissões adicionais."
            calculado={r ? `= ${moeda(r.despesas.comissaoPorOrigem['Comissão geral (sobre recebimento)'] ?? 0)}` : ''}
          >
            <NumInput valor={d0.comissaoPct} escala={100} onChange={(v) => sd((x) => void (x.comissaoPct = v ?? 0))} />
          </CampoV2>
        </GradeCampos>
        {linhasComComissao.length > 0 && (
          <p className="nota">
            {linhasComComissao.length} linha(s) de venda têm comissão no próprio plano de pagamento (página{' '}
            <button className="link-v2" onClick={() => ir('vendas')}>
              Vendas
            </button>
            ).
          </p>
        )}

        <div className="subbloco">
          <h4>Comissões adicionais</h4>
          {(d0.comissoesExtras ?? []).length > 0 && (
            <table className="tabela-v2 compacta" style={{ maxWidth: 1000 }}>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Como é paga</th>
                  <th className="dir">%</th>
                  <th>Detalhe</th>
                  <th className="dir">Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(d0.comissoesExtras ?? []).map((c, k) => {
                  const setC = (n: ComissaoExtra) => sd((x) => void (x.comissoesExtras![k] = n));
                  return (
                    <tr key={k}>
                      <td>
                        <input value={c.nome} onChange={(ev) => setC({ ...c, nome: ev.target.value })} />
                      </td>
                      <td>
                        <select
                          value={c.forma}
                          onChange={(ev) => {
                            const f = ev.target.value as ComissaoExtra['forma'];
                            const pctAtual = 'pct' in c ? c.pct : 0;
                            setC(
                              f === 'LIVRE'
                                ? { nome: c.nome, forma: 'LIVRE', lancamentos: {} }
                                : f === 'INTEGRAL'
                                  ? { nome: c.nome, forma: 'INTEGRAL', pct: pctAtual, deslocamentoMeses: 1 }
                                  : { nome: c.nome, forma: f, pct: pctAtual },
                            );
                          }}
                        >
                          <option value="VSO">sobre a venda, no mês da venda</option>
                          <option value="INTEGRAL">sobre a venda, meses depois</option>
                          <option value="PARCIAL">sobre o recebimento</option>
                          <option value="LIVRE">valores em R$ por mês</option>
                        </select>
                      </td>
                      <td className="dir">{'pct' in c ? <NumInput valor={c.pct} escala={100} largura={60} onChange={(v) => setC({ ...c, pct: v ?? 0 })} /> : '—'}</td>
                      <td>
                        {c.forma === 'INTEGRAL' && (
                          <span className="linha-campos">
                            <NumInput valor={c.deslocamentoMeses} casas={0} largura={44} onChange={(v) => setC({ ...c, deslocamentoMeses: Math.max(0, Math.round(v ?? 0)) })} />
                            meses depois da venda
                          </span>
                        )}
                        {c.forma === 'LIVRE' && <span className="cinza">{Object.keys(c.lancamentos).length} meses lançados (abaixo)</span>}
                      </td>
                      <td className="dir">{r ? moeda(r.despesas.comissaoPorOrigem[c.nome] ?? 0) : ''}</td>
                      <td>
                        <button className="x" title="Remover" onClick={() => sd((x) => void x.comissoesExtras!.splice(k, 1))}>
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {(d0.comissoesExtras ?? []).map((c, k) =>
            c.forma === 'LIVRE' ? (
              <div key={`l${k}`} style={{ marginTop: 8 }}>
                <div className="subtitulo-grade">{c.nome}: valores por mês</div>
                <TabelaMeses valor={c.lancamentos} mesBase={e.mesBase} onChange={(m) => sd((x) => void ((x.comissoesExtras![k] as typeof c).lancamentos = m))} />
              </div>
            ) : null,
          )}
          <button className="botao leve" onClick={() => sd((x) => void (x.comissoesExtras ??= []).push({ nome: 'Premiação', forma: 'VSO', pct: 0 }))}>
            + comissão adicional
          </button>
        </div>

        {r && (
          <div className="subbloco">
            <h4>Comissão no estudo</h4>
            <table className="tabela-v2" style={{ maxWidth: 760 }}>
              <thead>
                <tr>
                  <th>Origem</th>
                  <th className="dir">Valor</th>
                  <th className="dir">% das vendas</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(r.despesas.comissaoPorOrigem).map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td className="dir">{moeda(v)}</td>
                    <td className="dir">{vendas ? pct(v / vendas, 2) : '—'}</td>
                  </tr>
                ))}
                {!Object.keys(r.despesas.comissaoPorOrigem).length && (
                  <tr>
                    <td className="cinza" colSpan={3}>
                      Nenhuma comissão no estudo.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <b>Comissão total</b>
                  </td>
                  <td className="dir">
                    <b>{moeda(comissaoTotal)}</b>
                  </td>
                  <td className="dir">
                    <b>{vendas ? pct(comissaoTotal / vendas, 2) : '—'}</b>
                  </td>
                </tr>
              </tfoot>
            </table>
            <p className="nota">
              Vendas realizadas no estudo: {moeda(vendas)}. Compare a coluna “% das vendas” com o percentual que você combinou com a imobiliária: se der diferente,
              alguma comissão está sobre outra base (recebido em vez de vendido) ou duplicada.
            </p>
          </div>
        )}
      </Bloco>

      <Bloco n={3} titulo="Taxa de incorporação" subtitulo="Remuneração da incorporadora (estrutura, equipe, gestão), lançada como despesa do empreendimento.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Taxa" dica="% do VGV" calculado={`= ${moeda(ti.pct * base(ti.base))}`}>
            <NumInput valor={ti.pct} escala={100} onChange={(v) => setTi((t) => void (t.pct = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Sobre">
            <select value={ti.base} onChange={(ev) => setTi((t) => void (t.base = ev.target.value as BaseVgv))}>
              {Object.entries(ROTULO_BASE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </CampoV2>
          <CampoV2 rotulo="De" dica="mês" calculado={rotuloMesLongo(e.mesBase, ti.mesInicio)}>
            <NumInput valor={ti.mesInicio} casas={0} onChange={(v) => setTi((t) => void (t.mesInicio = Math.max(1, Math.round(v ?? 1))))} />
          </CampoV2>
          <CampoV2 rotulo="Até" dica="mês" calculado={`${rotuloMesLongo(e.mesBase, ti.mesFim)} · ${Math.max(0, ti.mesFim - ti.mesInicio + 1)} meses`}>
            <NumInput valor={ti.mesFim} casas={0} onChange={(v) => setTi((t) => void (t.mesFim = Math.max(1, Math.round(v ?? 1))))} />
          </CampoV2>
        </GradeCampos>
        <div style={{ margin: '10px 0' }}>
          <Segmentado
            valor={ti.forma ?? 'LINEAR'}
            opcoes={[
              ['LINEAR', 'Igual todo mês'],
              ['PCT_RECEITA', 'Conforme a receita'],
              ['VERBAS', 'Por itens (escritório, equipe…)'],
            ]}
            onChange={(f) => setTi((t) => void ((t.forma = f), f === 'VERBAS' && (t.verbas ??= [])))}
          />
        </div>
        {(ti.forma ?? 'LINEAR') === 'VERBAS' && (
          <>
            <p className="nota">Cada item tem o seu cronograma. O que sobrar do valor previsto é distribuído igualmente entre o mês inicial e o final.</p>
            <table className="tabela-v2 compacta" style={{ maxWidth: 900 }}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="dir">Valor total (R$)</th>
                  <th className="dir">1º mês</th>
                  <th className="dir">Parcelas</th>
                  <th>Período</th>
                  <th className="dir">Por mês</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(ti.verbas ?? []).map((v, k) => (
                  <tr key={k}>
                    <td>
                      <input value={v.nome} onChange={(ev) => setTi((t) => void (t.verbas![k].nome = ev.target.value))} />
                    </td>
                    <td className="dir">
                      <NumInput valor={v.valor} agrupar largura={110} onChange={(n) => setTi((t) => void (t.verbas![k].valor = n ?? 0))} />
                    </td>
                    <td className="dir">
                      <NumInput valor={v.mesInicio} casas={0} largura={50} onChange={(n) => setTi((t) => void (t.verbas![k].mesInicio = Math.max(1, Math.round(n ?? 1))))} />
                    </td>
                    <td className="dir">
                      <NumInput valor={v.nParcelas} casas={0} largura={50} onChange={(n) => setTi((t) => void (t.verbas![k].nParcelas = Math.max(1, Math.round(n ?? 1))))} />
                    </td>
                    <td className="cinza">
                      {rotuloMes(e.mesBase, v.mesInicio)}
                      {v.nParcelas > 1 ? ` a ${rotuloMes(e.mesBase, v.mesInicio + v.nParcelas - 1)}` : ''}
                    </td>
                    <td className="dir cinza">{moeda(v.valor / Math.max(1, v.nParcelas))}</td>
                    <td>
                      <button className="x" onClick={() => setTi((t) => void t.verbas!.splice(k, 1))}>
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Soma dos itens</td>
                  <td className="dir">{moeda((ti.verbas ?? []).reduce((a, v) => a + v.valor, 0))}</td>
                  <td colSpan={5} className="cinza">
                    de {moeda(ti.pct * base(ti.base))} previstos
                  </td>
                </tr>
              </tfoot>
            </table>
            <button className="botao leve" onClick={() => setTi((t) => void (t.verbas ??= []).push({ nome: 'Item', valor: 0, mesInicio: t.mesInicio, nParcelas: 1 }))}>
              + item
            </button>
          </>
        )}
        {r && (
          <div className="indicadores-linha">
            <span>
              Lançado no estudo: <b>{moeda(tiTotal)}</b>
            </span>
            {r.despesas.taxaIncorporacaoEstouro > 0 && (
              <span className="alerta">
                Os itens passam do previsto em <b>{moeda(r.despesas.taxaIncorporacaoEstouro)}</b>
              </span>
            )}
          </div>
        )}
      </Bloco>

      <Bloco n={4} titulo="Impostos" subtitulo="Regime tributário e alíquotas sobre a receita recebida.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Regime" largo ajuda="Usado para conferir as alíquotas. O motor não traz alíquotas prontas: você informa as alíquotas abaixo.">
            <select value={tb?.regime ?? ''} onChange={(ev) => (ev.target.value ? setTb((t) => void (t.regime = ev.target.value as Tributacao['regime'])) : set((d) => void (d.tributacao = undefined)))}>
              <option value="">não informado</option>
              <option value="RET">RET (regime especial de tributação, com patrimônio de afetação)</option>
              <option value="RET_INTERESSE_SOCIAL">RET de interesse social</option>
              <option value="LUCRO_PRESUMIDO">Lucro presumido</option>
              <option value="OUTRO">Outro</option>
            </select>
          </CampoV2>
          {tb && (
            <>
              <CampoV2 rotulo="Patrimônio de afetação">
                <label className="liga">
                  <input type="checkbox" checked={tb.patrimonioAfetacao} onChange={(ev) => setTb((t) => void (t.patrimonioAfetacao = ev.target.checked))} /> sim
                </label>
              </CampoV2>
              {(tb.regime === 'RET' || tb.regime === 'RET_INTERESSE_SOCIAL') && (
                <CampoV2 rotulo="Mês da opção pelo RET" ajuda="Em branco, o sistema considera o mês 1 do estudo.">
                  <input type="month" value={tb.mesOpcaoRet ?? ''} onChange={(ev) => setTb((t) => void (t.mesOpcaoRet = ev.target.value || undefined))} />
                </CampoV2>
              )}
            </>
          )}
        </GradeCampos>
        <table className="tabela-v2 compacta" style={{ maxWidth: 900, marginTop: 10 }}>
          <thead>
            <tr>
              <th>Imposto</th>
              <th className="dir">Alíquota (%)</th>
              <th>Entra no resultado como</th>
              <th className="dir">Valor no estudo</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {e.impostos.map((i, k) => (
              <tr key={k}>
                <td>
                  <input value={i.nome} onChange={(ev) => set((d) => void (d.impostos[k].nome = ev.target.value))} />
                </td>
                <td className="dir">
                  <NumInput valor={i.aliquota} escala={100} casas={4} largura={70} onChange={(v) => set((d) => void (d.impostos[k].aliquota = v ?? 0))} />
                </td>
                <td>
                  <select value={i.grupo} onChange={(ev) => set((d) => void (d.impostos[k].grupo = ev.target.value as 'RECEITA' | 'LUCRO'))}>
                    <option value="RECEITA">custo sobre a receita</option>
                    <option value="LUCRO">imposto depois do lucro operacional</option>
                  </select>
                </td>
                <td className="dir">{moeda(i.aliquota * receita)}</td>
                <td>
                  <button className="x" title="Remover" onClick={() => set((d) => void d.impostos.splice(k, 1))}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>
                <b>Total</b>
              </td>
              <td className="dir">
                <b>{pct(aliqTotal, 2)}</b>
              </td>
              <td className="cinza">da receita recebida ({moeda(receita)})</td>
              <td className="dir">
                <b>{moeda(impRec + impLuc)}</b>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
        <button className="botao leve" onClick={() => set((d) => void d.impostos.push({ nome: 'Imposto', aliquota: 0, grupo: 'RECEITA' }))}>
          + imposto
        </button>
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Marketing', valor: moeda(mkt), nota: `${pct(d0.marketingPct, 2)} do ${ROTULO_BASE[d0.marketingBase].split(' (')[0]}` },
          { rotulo: 'Comissões', valor: moeda(comissaoTotal), nota: vendas ? `${pct(comissaoTotal / vendas, 2)} das vendas` : '' },
          {
            rotulo: 'Taxa de incorporação',
            valor: moeda(tiTotal),
            estado: r && r.despesas.taxaIncorporacaoEstouro > 0 ? 'alerta' : undefined,
            nota: r && r.despesas.taxaIncorporacaoEstouro > 0 ? 'itens acima do previsto' : `${pct(ti.pct, 2)} do VGV`,
          },
          { rotulo: 'Impostos', valor: moeda(impRec + impLuc), nota: `${pct(aliqTotal, 2)} da receita recebida` },
          {
            rotulo: 'Total desta página',
            valor: moeda(mkt + comissaoTotal + tiTotal + impRec + impLuc),
            nota: r?.mix.vgvBruto ? `${pct((mkt + comissaoTotal + tiTotal + impRec + impLuc) / r.mix.vgvBruto, 1)} do VGV bruto` : '',
          },
        ]}
      />
    </>
  );
}
