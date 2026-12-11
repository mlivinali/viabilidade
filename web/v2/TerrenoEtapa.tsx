import { useState } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import { valorPermutaFinanceira } from '../../src/motor/produto';
import type { Estudo, Parcelamento, Permuta, Terreno } from '../../src/motor/tipos';
import { decimal, inteiro, moeda, pct } from '../formato';
import { NumInput } from '../ui';
import { novoId } from '../entrada/comum';
import { confirmar } from './dialogo';
import { ETAPAS, type IdEtapa } from './etapas';
import { Bloco, CabecalhoEtapa, CampoV2, ComoFunciona, Conferencia, CronogramaLeitura, GradeCampos, RessalvasDaEtapa, rotuloMesLongo, Segmentado } from './moldura';

type Props = { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null; ir: (id: IdEtapa) => void };

const novoTerreno = (n: number): Terreno => ({
  id: novoId('terreno'),
  nome: `Terreno ${n}`,
  area: 0,
  valorM2: 0,
  valorM2Itbi: 0,
  aliquotaItbiRegistro: 0.03,
  outorga: 0,
  comissaoTerrenoPct: 0,
  comissaoPermutaPct: 0,
  aquisicao: 'COMPRA',
  valorDinheiroMista: 0,
  permuta: { tipo: 'NENHUMA' },
  pagamento: { mesEntrada: 1, nParcelas: 0, mesPrimeiraParcela: 2 },
});

const permutaPadrao = (tipo: Permuta['tipo']): Permuta =>
  tipo === 'NENHUMA'
    ? { tipo }
    : tipo === 'FISICA_PCT_VGV'
      ? { tipo, pct: 0 }
      : tipo === 'FISICA_UNIDADES'
        ? { tipo, unidades: [] }
        : tipo === 'FISICA_AREA'
          ? { tipo, areaPrivativa: 0 }
          : { tipo, pct: 0, base: 'VGV_BRUTO', minimo: 0 };

const ROTULO_AQUISICAO = { COMPRA: 'Compra', PERMUTA: 'Permuta', MISTA: 'Mista' } as const;

/** Números de um terreno para a tabela-resumo e o cartão. */
function numeros(t: Terreno, r: Resultado | null) {
  const res = r?.terreno.itens.find((x) => x.id === t.id);
  const fisica = r?.mix.permutaPorTerreno[t.id] ?? 0;
  const financeira = r ? valorPermutaFinanceira(t, r.mix) : 0;
  const encargos = res ? res.itbiRegistro + res.outorga + res.comissaoTerreno + res.comissaoPermuta + (res.encargos ?? 0) : 0;
  const dinheiro = res?.dinheiro ?? 0;
  return { res, fisica, financeira, encargos, dinheiro, total: dinheiro + fisica + financeira + encargos };
}

export function TerrenoEtapa({ e, set, r, ir }: Props) {
  const etapa = ETAPAS.find((x) => x.id === 'terreno')!;
  const vgv = r?.mix.vgvBruto ?? 0;
  const areaPriv = r?.mix.areaPrivativa ?? 0;
  const linhas = e.terrenos.map((t) => ({ t, n: numeros(t, r) }));
  const soma = (f: (x: (typeof linhas)[number]) => number) => linhas.reduce((a, x) => a + f(x), 0);
  const tot = {
    area: soma((x) => x.t.area),
    comercial: soma((x) => x.t.area * x.t.valorM2),
    dinheiro: soma((x) => x.n.dinheiro),
    fisica: soma((x) => x.n.fisica),
    financeira: soma((x) => x.n.financeira),
    encargos: soma((x) => x.n.encargos),
    total: soma((x) => x.n.total),
  };
  const mudar = (i: number, f: (t: Terreno) => void) => set((d) => void f(d.terrenos[i]));

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="terreno" />
      <ComoFunciona>
        <p>
          Cada terreno (ou cada proprietário) é cadastrado separado, com a forma de aquisição, os custos e o cronograma de pagamento próprios. O terreno pode ser
          pago de três formas: <b>compra</b> (dinheiro), <b>permuta</b> (o dono recebe parte do empreendimento) ou <b>mista</b> (parte em dinheiro, parte em
          permuta).
        </p>
        <p>
          Na <b>permuta física</b> o dono recebe unidades ou área construída: não sai dinheiro do caixa, mas essas unidades deixam de ser vendidas (o VGV líquido
          cai, veja a página Produto e VGV). Na <b>permuta financeira</b> o dono recebe um percentual das vendas, pago à medida que o dinheiro das vendas entra.
        </p>
        <p>
          Sobre o terreno ainda incidem os <b>custos de aquisição</b>: ITBI e registro (sobre o valor venal), outorga onerosa e comissões de corretagem. Esses
          custos e a parte em dinheiro seguem o cronograma de pagamento de cada terreno.
        </p>
      </ComoFunciona>

      <Bloco
        n={1}
        titulo="Resumo do terreno"
        subtitulo="Quanto o terreno custa ao todo, somando dinheiro, permuta e custos de aquisição."
        acoes={
          <button className="botao leve" onClick={() => set((d) => void d.terrenos.push(novoTerreno(d.terrenos.length + 1)))}>
            + terreno
          </button>
        }
      >
        <div className="rolagem-x">
          <table className="tabela-v2">
            <thead>
              <tr>
                <th>Terreno</th>
                <th className="dir">Área (m²)</th>
                <th className="dir">Valor comercial</th>
                <th>Aquisição</th>
                <th className="dir">Dinheiro</th>
                <th className="dir">Permuta física</th>
                <th className="dir">Permuta financeira</th>
                <th className="dir">Custos de aquisição</th>
                <th className="dir">Custo total</th>
                <th className="dir">% VGV</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ t, n }) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.nome}</b>
                  </td>
                  <td className="dir">{decimal(t.area)}</td>
                  <td className="dir">{moeda(t.area * t.valorM2)}</td>
                  <td>{ROTULO_AQUISICAO[t.aquisicao]}</td>
                  <td className="dir">{n.dinheiro ? moeda(n.dinheiro) : '—'}</td>
                  <td className="dir">{n.fisica ? moeda(n.fisica) : '—'}</td>
                  <td className="dir">{n.financeira ? moeda(n.financeira) : '—'}</td>
                  <td className="dir">{moeda(n.encargos)}</td>
                  <td className="dir">
                    <b>{moeda(n.total)}</b>
                  </td>
                  <td className="dir">{vgv ? pct(n.total / vgv, 1) : '—'}</td>
                </tr>
              ))}
            </tbody>
            {linhas.length > 1 && (
              <tfoot>
                <tr>
                  <td>
                    <b>Total</b>
                  </td>
                  <td className="dir">{decimal(tot.area)}</td>
                  <td className="dir">{moeda(tot.comercial)}</td>
                  <td />
                  <td className="dir">{moeda(tot.dinheiro)}</td>
                  <td className="dir">{moeda(tot.fisica)}</td>
                  <td className="dir">{moeda(tot.financeira)}</td>
                  <td className="dir">{moeda(tot.encargos)}</td>
                  <td className="dir">
                    <b>{moeda(tot.total)}</b>
                  </td>
                  <td className="dir">{vgv ? pct(tot.total / vgv, 1) : '—'}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <div className="indicadores-linha">
          <span>
            Terreno por m² privativo vendável: <b>{areaPriv ? moeda(tot.total / areaPriv) : '—'}</b>
          </span>
          <span>
            Terreno sobre o VGV bruto: <b>{vgv ? pct(tot.total / vgv, 1) : '—'}</b>
          </span>
          <span>
            Sai do caixa (dinheiro + custos): <b>{moeda(tot.dinheiro + tot.encargos)}</b>
          </span>
          <span>
            Pago em produto ou vendas (permutas): <b>{moeda(tot.fisica + tot.financeira)}</b>
          </span>
        </div>
      </Bloco>

      {e.terrenos.map((t, i) => (
        <CartaoTerreno
          key={t.id}
          n={i + 2}
          t={t}
          e={e}
          r={r}
          mudar={(f) => mudar(i, f)}
          ir={ir}
          duplicar={() =>
            set((d) => void d.terrenos.splice(i + 1, 0, { ...structuredClone(d.terrenos[i]), id: novoId('terreno'), nome: `${d.terrenos[i].nome} (cópia)` }))
          }
          remover={
            e.terrenos.length > 1
              ? () =>
                  void confirmar(`Remover o terreno "${t.nome}"?`, { confirmar: 'Remover', perigo: true, texto: 'Dá para desfazer com Ctrl+Z.' }).then(
                    (ok) => ok && set((d) => void d.terrenos.splice(i, 1)),
                  )
              : undefined
          }
        />
      ))}

      <Conferencia
        itens={[
          { rotulo: 'Área do terreno', valor: `${decimal(tot.area)} m²`, nota: `${e.terrenos.length} ${e.terrenos.length === 1 ? 'terreno' : 'terrenos'}` },
          { rotulo: 'Valor comercial', valor: moeda(tot.comercial), nota: tot.area ? `${moeda(tot.comercial / tot.area)}/m² de terreno` : '' },
          { rotulo: 'Custo total do terreno', valor: moeda(tot.total), nota: vgv ? `${pct(tot.total / vgv, 1)} do VGV bruto` : '' },
          { rotulo: 'Sai do caixa', valor: moeda(tot.dinheiro + tot.encargos), nota: 'dinheiro + custos de aquisição' },
          { rotulo: 'Permutas', valor: moeda(tot.fisica + tot.financeira), nota: `física ${moeda(tot.fisica)} · financeira ${moeda(tot.financeira)}` },
        ]}
      />
    </>
  );
}

function CartaoTerreno(p: {
  n: number;
  t: Terreno;
  e: Estudo;
  r: Resultado | null;
  mudar: (f: (t: Terreno) => void) => void;
  ir: (id: IdEtapa) => void;
  duplicar: () => void;
  remover?: () => void;
}) {
  const { t, e, r, mudar } = p;
  const { res, fisica, financeira } = numeros(t, r);
  const comercial = t.area * t.valorM2;
  const perm = t.permuta;
  const data = (m: number) => `mês ${m} · ${rotuloMesLongo(e.mesBase, m)}`;
  const custoCaixa = res?.custoCaixa ?? 0;
  const cr = t.cronogramas ?? {};
  const foraDoPrincipal =
    (res?.encargos ?? 0) +
    (cr.itbi ? res?.itbiRegistro ?? 0 : 0) +
    (cr.outorga ? t.outorga : 0) +
    (cr.comissao ? (res?.comissaoTerreno ?? 0) + (res?.comissaoPermuta ?? 0) : 0);
  const principal = custoCaixa - foraDoPrincipal;
  const entrada = Math.min(t.pagamento.valorEntrada ?? principal, principal);
  const saldo = principal - entrada;
  const setCron = (k: 'itbi' | 'outorga' | 'comissao', v: Parcelamento | undefined) =>
    mudar((x) => {
      const c = { ...(x.cronogramas ?? {}) };
      if (v) c[k] = v;
      else delete c[k];
      x.cronogramas = Object.keys(c).length ? c : undefined;
    });
  const [todasTip, setTodasTip] = useState(false);
  const qtdPermutada = (id: string) => (perm.tipo === 'FISICA_UNIDADES' ? perm.unidades.find((u) => u.tipologiaId === id)?.quantidade ?? 0 : 0);
  const tipVisiveis = todasTip ? e.mix : e.mix.filter((tp) => qtdPermutada(tp.id) > 0);

  return (
    <Bloco
      n={p.n}
      titulo={t.nome || 'Terreno sem nome'}
      subtitulo={`${ROTULO_AQUISICAO[t.aquisicao]} · ${decimal(t.area)} m² · custo em caixa ${moeda(custoCaixa)}`}
      acoes={
        <>
          <button className="link-v2" onClick={p.duplicar}>
            duplicar
          </button>
          {p.remover && (
            <button className="link-v2 perigo" onClick={p.remover}>
              remover
            </button>
          )}
        </>
      }
    >
      <div className="subbloco primeiro">
        <h4>Terreno e valor</h4>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Nome ou proprietário">
            <input value={t.nome} onChange={(ev) => mudar((x) => void (x.nome = ev.target.value))} />
          </CampoV2>
          <CampoV2 rotulo="Área do terreno" dica="m²">
            <NumInput valor={t.area} agrupar onChange={(v) => mudar((x) => void (x.area = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Valor por m²" dica="R$/m²" ajuda="Valor de mercado negociado com o proprietário." calculado={`valor comercial ${moeda(comercial)}`}>
            <NumInput valor={t.valorM2} agrupar casas={2} onChange={(v) => mudar((x) => void (x.valorM2 = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Valor comercial" dica="R$" ajuda="Digite o valor total para recalcular o valor por m²." calculado="área × valor por m²">
            <NumInput
              valor={Math.round(comercial * 100) / 100}
              agrupar
              casas={2}
              onChange={(v) => v !== undefined && t.area > 0 && mudar((x) => void (x.valorM2 = v / x.area))}
            />
          </CampoV2>
        </GradeCampos>
      </div>

      <div className="subbloco">
        <h4>Forma de aquisição</h4>
        <div style={{ marginBottom: 12 }}>
          <Segmentado
            valor={t.aquisicao}
            opcoes={[
              ['COMPRA', 'Compra em dinheiro'],
              ['PERMUTA', 'Permuta'],
              ['MISTA', 'Mista (dinheiro + permuta)'],
            ]}
            onChange={(v) =>
              mudar((x) => {
                x.aquisicao = v;
                if (v !== 'COMPRA' && x.permuta.tipo === 'NENHUMA') x.permuta = permutaPadrao('FISICA_PCT_VGV');
              })
            }
          />
        </div>
        {t.aquisicao === 'COMPRA' && <p className="nota">O valor comercial inteiro é pago em dinheiro, no cronograma abaixo.</p>}
        {t.aquisicao !== 'COMPRA' && (
          <>
            <GradeCampos colunas={4}>
              {t.aquisicao === 'MISTA' && (
                <CampoV2 rotulo="Parte em dinheiro" dica="R$" calculado={comercial ? `${pct(t.valorDinheiroMista / comercial, 1)} do valor comercial` : ''}>
                  <NumInput valor={t.valorDinheiroMista} agrupar casas={2} onChange={(v) => mudar((x) => void (x.valorDinheiroMista = v ?? 0))} />
                </CampoV2>
              )}
              <CampoV2 rotulo="Tipo de permuta" largo>
                <select value={perm.tipo} onChange={(ev) => mudar((x) => void (x.permuta = permutaPadrao(ev.target.value as Permuta['tipo'])))}>
                  <option value="FISICA_PCT_VGV">Física: % do VGV em unidades</option>
                  <option value="FISICA_UNIDADES">Física: unidades específicas</option>
                  <option value="FISICA_AREA">Física: área privativa</option>
                  <option value="FINANCEIRA">Financeira: % das vendas em dinheiro</option>
                  <option value="NENHUMA">Nenhuma (ainda não definida)</option>
                </select>
              </CampoV2>
              {perm.tipo === 'FISICA_PCT_VGV' && (
                <CampoV2 rotulo="Percentual do VGV" dica="% do VGV bruto" calculado={`= ${moeda(fisica)} em unidades`}>
                  <NumInput valor={perm.pct} escala={100} onChange={(v) => mudar((x) => void (x.permuta = { ...perm, pct: v ?? 0 }))} />
                </CampoV2>
              )}
              {perm.tipo === 'FISICA_AREA' && (
                <CampoV2 rotulo="Área privativa entregue" dica="m²" calculado={`= ${moeda(fisica)} ao preço médio por m²`}>
                  <NumInput valor={perm.areaPrivativa} onChange={(v) => mudar((x) => void (x.permuta = { ...perm, areaPrivativa: v ?? 0 }))} />
                </CampoV2>
              )}
              {perm.tipo === 'FINANCEIRA' && (
                <>
                  <CampoV2 rotulo="Percentual das vendas" dica="%" calculado={`= ${moeda(financeira)} ao longo das vendas`}>
                    <NumInput valor={perm.pct} escala={100} onChange={(v) => mudar((x) => void (x.permuta = { ...perm, pct: v ?? 0 }))} />
                  </CampoV2>
                  <CampoV2 rotulo="Sobre">
                    <select value={perm.base} onChange={(ev) => mudar((x) => void (x.permuta = { ...perm, base: ev.target.value as 'VGV_BRUTO' | 'VGV_LIQUIDO' }))}>
                      <option value="VGV_BRUTO">VGV bruto</option>
                      <option value="VGV_LIQUIDO">VGV líquido</option>
                    </select>
                  </CampoV2>
                  <CampoV2 rotulo="Mínimo garantido" dica="R$" ajuda="Se o percentual das vendas der menos que isso, o dono recebe o mínimo.">
                    <NumInput valor={perm.minimo} agrupar onChange={(v) => mudar((x) => void (x.permuta = { ...perm, minimo: v ?? 0 }))} />
                  </CampoV2>
                </>
              )}
            </GradeCampos>
            {perm.tipo === 'FISICA_UNIDADES' && (
              <table className="tabela-v2 compacta" style={{ maxWidth: 680 }}>
                <thead>
                  <tr>
                    <th>Tipologia</th>
                    <th className="dir">No produto</th>
                    <th className="dir">Entregues ao dono</th>
                    <th className="dir">Valor de tabela</th>
                  </tr>
                </thead>
                <tbody>
                  {tipVisiveis.map((tp) => {
                    const q = perm.unidades.find((u) => u.tipologiaId === tp.id)?.quantidade ?? 0;
                    return (
                      <tr key={tp.id}>
                        <td>{tp.nome}</td>
                        <td className="dir">{inteiro(tp.quantidade)}</td>
                        <td className="dir">
                          <NumInput
                            valor={q}
                            largura={56}
                            casas={0}
                            onChange={(n) =>
                              mudar(
                                (x) =>
                                  void (x.permuta = {
                                    ...perm,
                                    unidades: [...perm.unidades.filter((u) => u.tipologiaId !== tp.id), ...(n ? [{ tipologiaId: tp.id, quantidade: Math.round(n) }] : [])],
                                  }),
                              )
                            }
                          />
                        </td>
                        <td className="dir cinza">{q ? moeda(q * tp.areaPrivativa * tp.precoM2) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  {tipVisiveis.length < e.mix.length && (
                    <tr>
                      <td colSpan={4}>
                        <button className="link-v2" onClick={() => setTodasTip(true)}>
                          {tipVisiveis.length ? 'incluir outras tipologias' : 'escolher as tipologias entregues'} ({e.mix.length - tipVisiveis.length} sem permuta)
                        </button>
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={3}>
                      <b>Permuta física deste terreno</b>
                    </td>
                    <td className="dir">
                      <b>{moeda(fisica)}</b>
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
            {comercial > 0 && fisica + financeira + (t.aquisicao === 'MISTA' ? t.valorDinheiroMista : 0) > 0 && (
              <p className="nota">
                O dono recebe {moeda(fisica + financeira + (t.aquisicao === 'MISTA' ? t.valorDinheiroMista : 0))}, ou{' '}
                <b>{pct((fisica + financeira + (t.aquisicao === 'MISTA' ? t.valorDinheiroMista : 0)) / comercial, 0)}</b> do valor comercial de {moeda(comercial)}.
                {fisica > 0 && (
                  <>
                    {' '}
                    As unidades permutadas saem da venda (veja{' '}
                    <button className="link-v2" onClick={() => p.ir('mix')}>
                      Produto e VGV
                    </button>
                    ).
                  </>
                )}
              </p>
            )}
          </>
        )}
      </div>

      <div className="subbloco">
        <h4>Custos de aquisição</h4>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Valor venal por m²" dica="R$/m²" ajuda="Base de cálculo do ITBI definida pela prefeitura." calculado={`base do ITBI ${moeda(t.area * t.valorM2Itbi)}`}>
            <NumInput valor={t.valorM2Itbi} agrupar casas={2} onChange={(v) => mudar((x) => void (x.valorM2Itbi = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="ITBI + registro e escritura" dica="% do venal" calculado={`= ${moeda(res?.itbiRegistro ?? 0)}`}>
            <NumInput valor={t.aliquotaItbiRegistro} escala={100} onChange={(v) => mudar((x) => void (x.aliquotaItbiRegistro = v ?? 0))} />
            <PagamentoProprio valor={res?.itbiRegistro ?? 0} c={cr.itbi} mesBase={e.mesBase} onChange={(v) => setCron('itbi', v)} />
          </CampoV2>
          <CampoV2 rotulo="Outorga onerosa" dica="R$" ajuda="Contrapartida paga ao município para construir acima do coeficiente básico, quando houver.">
            <NumInput valor={t.outorga} agrupar onChange={(v) => mudar((x) => void (x.outorga = v ?? 0))} />
            <PagamentoProprio valor={t.outorga} c={cr.outorga} mesBase={e.mesBase} onChange={(v) => setCron('outorga', v)} />
          </CampoV2>
          <CampoV2 rotulo="Comissão sobre o terreno" dica="% do valor comercial" calculado={`= ${moeda(res?.comissaoTerreno ?? 0)}`}>
            <NumInput valor={t.comissaoTerrenoPct} escala={100} onChange={(v) => mudar((x) => void (x.comissaoTerrenoPct = v ?? 0))} />
            <PagamentoProprio
              rotulo="comissões"
              valor={(res?.comissaoTerreno ?? 0) + (res?.comissaoPermuta ?? 0)}
              c={cr.comissao}
              mesBase={e.mesBase}
              onChange={(v) => setCron('comissao', v)}
            />
          </CampoV2>
          {t.aquisicao !== 'COMPRA' && (
            <CampoV2 rotulo="Comissão sobre a permuta" dica="% do valor permutado" calculado={`= ${moeda(res?.comissaoPermuta ?? 0)}`}>
              <NumInput valor={t.comissaoPermutaPct} escala={100} onChange={(v) => mudar((x) => void (x.comissaoPermutaPct = v ?? 0))} />
            </CampoV2>
          )}
        </GradeCampos>
      </div>

      <div className="subbloco">
        <h4>Outros encargos do terreno</h4>
        <p className="nota">IPTU, taxas, certidões, demolição e outros gastos ligados ao terreno, cada um com seu cronograma.</p>
        {(t.encargos ?? []).length > 0 && (
          <table className="tabela-v2 compacta" style={{ maxWidth: 860 }}>
            <thead>
              <tr>
                <th>Encargo</th>
                <th className="dir">Valor total (R$)</th>
                <th className="dir">1º mês</th>
                <th className="dir">Parcelas</th>
                <th>Período</th>
                <th className="dir">Por parcela</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(t.encargos ?? []).map((x, k) => (
                <tr key={k}>
                  <td>
                    <input value={x.nome} onChange={(ev) => mudar((z) => void (z.encargos![k].nome = ev.target.value))} />
                  </td>
                  <td className="dir">
                    <NumInput valor={x.valor} agrupar largura={110} onChange={(v) => mudar((z) => void (z.encargos![k].valor = v ?? 0))} />
                  </td>
                  <td className="dir">
                    <NumInput valor={x.mesInicio} casas={0} largura={52} onChange={(v) => mudar((z) => void (z.encargos![k].mesInicio = Math.max(1, Math.round(v ?? 1))))} />
                  </td>
                  <td className="dir">
                    <NumInput valor={x.nParcelas} casas={0} largura={52} onChange={(v) => mudar((z) => void (z.encargos![k].nParcelas = Math.max(1, Math.round(v ?? 1))))} />
                  </td>
                  <td className="cinza">
                    {rotuloMesLongo(e.mesBase, x.mesInicio)}
                    {x.nParcelas > 1 ? ` a ${rotuloMesLongo(e.mesBase, x.mesInicio + x.nParcelas - 1)}` : ''}
                  </td>
                  <td className="dir cinza">{moeda(x.valor / Math.max(1, x.nParcelas))}</td>
                  <td>
                    <button className="x" title="Remover" onClick={() => mudar((z) => void z.encargos!.splice(k, 1))}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <button
          className="botao leve"
          onClick={() => mudar((z) => void (z.encargos ??= []).push({ nome: 'IPTU', valor: 0, mesInicio: 1, nParcelas: 12 }))}
        >
          + encargo
        </button>
      </div>

      <div className="subbloco">
        <h4>Pagamento em caixa</h4>
        <p className="nota">
          Este pagamento leva a parte em dinheiro e os custos de aquisição sem cronograma próprio: <b>{moeda(principal)}</b>
          {foraDoPrincipal > 0 && <> (mais {moeda(foraDoPrincipal)} em cronogramas próprios, total {moeda(custoCaixa)})</>}. A permuta financeira é paga junto
          com as vendas e não entra aqui.
        </p>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Mês da entrada" calculado={data(t.pagamento.mesEntrada)}>
            <NumInput valor={t.pagamento.mesEntrada} casas={0} onChange={(v) => mudar((x) => void (x.pagamento.mesEntrada = Math.max(1, Math.round(v ?? 1))))} />
          </CampoV2>
          <CampoV2 rotulo="Valor da entrada" dica="R$" ajuda="Em branco, todo o valor é pago na entrada." calculado={principal ? `${pct(entrada / principal, 1)} deste pagamento` : ''}>
            <NumInput
              valor={t.pagamento.valorEntrada}
              agrupar
              vazioPermitido
              onChange={(v) => mudar((x) => void (x.pagamento.valorEntrada = v === undefined ? undefined : v))}
            />
          </CampoV2>
          <CampoV2 rotulo="Parcelas do saldo" calculado={saldo > 0 && t.pagamento.nParcelas ? `${t.pagamento.nParcelas} × ${moeda(saldo / t.pagamento.nParcelas)}` : 'sem saldo a parcelar'}>
            <NumInput valor={t.pagamento.nParcelas} casas={0} onChange={(v) => mudar((x) => void (x.pagamento.nParcelas = Math.max(0, Math.round(v ?? 0))))} />
          </CampoV2>
          <CampoV2
            rotulo="Mês da 1ª parcela"
            calculado={t.pagamento.nParcelas ? `${data(t.pagamento.mesPrimeiraParcela)}, até ${rotuloMesLongo(e.mesBase, t.pagamento.mesPrimeiraParcela + t.pagamento.nParcelas - 1)}` : ''}
          >
            <NumInput
              valor={t.pagamento.mesPrimeiraParcela}
              casas={0}
              onChange={(v) => mudar((x) => void (x.pagamento.mesPrimeiraParcela = Math.max(1, Math.round(v ?? 1))))}
            />
          </CampoV2>
        </GradeCampos>
        {res && <CronogramaLeitura fluxo={res.fluxo} mesBase={e.mesBase} titulo="Cronograma deste terreno" />}
      </div>
    </Bloco>
  );
}

/** Liga um cronograma próprio (1º mês e parcelas) para um custo do terreno. */
function PagamentoProprio(p: { valor: number; c?: Parcelamento; mesBase: string; onChange: (v: Parcelamento | undefined) => void; rotulo?: string }) {
  return (
    <div className="pag-proprio">
      <label>
        <input type="checkbox" checked={!!p.c} onChange={(ev) => p.onChange(ev.target.checked ? { mesInicio: 1, nParcelas: 1 } : undefined)} /> pagamento próprio
        {p.rotulo ? ` (${p.rotulo})` : ''}
      </label>
      {p.c && (
        <div className="pag-proprio-campos">
          mês <NumInput valor={p.c.mesInicio} casas={0} largura={44} onChange={(v) => p.onChange({ ...p.c!, mesInicio: Math.max(1, Math.round(v ?? 1)) })} /> em{' '}
          <NumInput valor={p.c.nParcelas} casas={0} largura={40} onChange={(v) => p.onChange({ ...p.c!, nParcelas: Math.max(1, Math.round(v ?? 1)) })} />×{' '}
          <span className="cinza">
            {moeda(p.valor / Math.max(1, p.c.nParcelas))} a partir de {rotuloMesLongo(p.mesBase, p.c.mesInicio)}
          </span>
        </div>
      )}
    </div>
  );
}
