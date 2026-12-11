import { useState } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import type { Distribuicao, Estudo, Obra } from '../../src/motor/tipos';
import { decimal, moeda, pct, rotuloMes } from '../formato';
import { NumInput } from '../ui';
import { ETAPAS, type IdEtapa } from './etapas';
import { Bloco, CabecalhoEtapa, CampoV2, ComoFunciona, Conferencia, GradeCampos, PagamentoProprio, RessalvasDaEtapa, rotuloMesLongo, Segmentado } from './moldura';
import { TabelaMeses } from './TabelaMeses';

type Props = { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null; ir: (id: IdEtapa) => void };

const soma = (v: number[]) => v.reduce((a, x) => a + x, 0);

export function ObraEtapa({ e, set, r, ir }: Props) {
  const etapa = ETAPAS.find((x) => x.id === 'obra')!;
  const o = e.obra;
  const ro = r?.obra;
  const so = (f: (x: Obra) => void) => set((d) => void f(d.obra));
  const data = (m: number) => `mês ${m} · ${rotuloMesLongo(e.mesBase, m)}`;
  const areaTotal = o.areas.reduce((a, x) => a + x.area, 0);
  const areaEq = o.areas.reduce((a, x) => a + x.area * x.coeficiente, 0);
  const areaTerreno = e.terrenos.reduce((a, t) => a + t.area, 0);
  const areaProduto = r?.mix.areaPrivativa ?? 0;
  const vgv = r?.mix.vgvBruto ?? 0;
  const taxaAdmTotal = ro ? soma(ro.taxaAdm) : 0;
  const manutTotal = ro ? soma(ro.manutencao) : 0;
  const mesFim = o.mesInicio + o.prazoMeses - 1;
  const mesManut = o.manutencaoMes ?? mesFim + o.manutencaoMesesAposFim;
  const nManut = Math.max(1, Math.round(o.manutencaoParcelas ?? 1));
  const correcaoObra = ro ? soma(ro.correcao) : 0;

  const custos = ro
    ? [
        { nome: 'Construção', valor: ro.custoBase, como: `${moeda(o.custoM2Equivalente)}/m² × ${decimal(areaEq)} m² equivalentes` },
        { nome: 'Projetos', valor: ro.projetos, como: `${moeda(o.projetosM2AreaTotal)}/m² × ${decimal(areaTotal)} m² de área total` },
        { nome: 'Infraestrutura', valor: ro.infra, como: `${moeda(o.infraM2Terreno)}/m² × ${decimal(areaTerreno)} m² de terreno` },
        { nome: 'Verbas', valor: ro.verbas, como: `${o.verbas.length} ${o.verbas.length === 1 ? 'verba' : 'verbas'}` },
        { nome: 'Contingência', valor: ro.contingencia, como: `${pct(o.contingenciaPct ?? 0, 1)} sobre os itens acima` },
      ]
    : [];

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="obra" />
      <ComoFunciona>
        <p>
          O custo da obra é calculado sobre a <b>área equivalente</b>: cada ambiente (apartamentos, garagem, áreas comuns) tem um coeficiente que diz quanto o m²
          dele custa em relação ao m² padrão. Área equivalente × custo por m² equivalente = custo de construção. Projetos, infraestrutura, verbas e contingência
          se somam a ele.
        </p>
        <p>
          O desembolso segue a <b>curva da obra</b> (linear, curva S ou manual) entre o início e a entrega. Itens com pagamento próprio (ex.: projetos pagos antes
          da obra) ficam fora da curva. A <b>taxa de administração</b> e a <b>manutenção pós-obra</b> são custos à parte, com blocos próprios abaixo.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="Prazo e curva da obra" subtitulo="Quando a obra começa, quanto dura e como o desembolso se distribui no tempo.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Mês de início" calculado={data(o.mesInicio)}>
            <NumInput valor={o.mesInicio} casas={0} onChange={(v) => so((x) => void (x.mesInicio = Math.max(1, Math.round(v ?? 1))))} />
          </CampoV2>
          <CampoV2 rotulo="Prazo" dica="meses" calculado={`entrega em ${data(mesFim)}`}>
            <NumInput
              valor={o.prazoMeses}
              casas={0}
              onChange={(v) =>
                so((x) => {
                  x.prazoMeses = Math.max(1, Math.round(v ?? 1));
                  if (x.distribuicao.tipo === 'MANUAL') {
                    const p = x.distribuicao.pesos;
                    x.distribuicao.pesos = Array.from({ length: x.prazoMeses }, (_, k) => p[k] ?? 1);
                  }
                })
              }
            />
          </CampoV2>
          <CampoV2 rotulo="Curva de desembolso" largo>
            <Segmentado
              valor={o.distribuicao.tipo}
              opcoes={[
                ['LINEAR', 'Linear'],
                ['CURVA_S', 'Curva S'],
                ['MANUAL', 'Manual (% por mês)'],
              ]}
              onChange={(t) =>
                so(
                  (x) =>
                    void (x.distribuicao = (
                      t === 'LINEAR' ? { tipo: t } : t === 'CURVA_S' ? { tipo: t, expoente: 2 } : { tipo: t, pesos: new Array(x.prazoMeses).fill(1) }
                    ) as Distribuicao),
                )
              }
            />
          </CampoV2>
          {o.distribuicao.tipo === 'CURVA_S' && (
            <CampoV2
              rotulo="Intensidade da curva S"
              ajuda="1 = linear. Valores maiores concentram o desembolso no meio da obra (início e fim mais leves). 2 é um ponto de partida comum."
              calculado={o.distribuicao.expoente <= 1 ? 'equivale à linear' : o.distribuicao.expoente < 2 ? 'curva suave' : 'meio da obra concentrado'}
            >
              <NumInput
                valor={o.distribuicao.expoente}
                casas={2}
                onChange={(v) => so((x) => void (x.distribuicao.tipo === 'CURVA_S' && (x.distribuicao.expoente = Math.max(0.1, v ?? 2))))}
              />
            </CampoV2>
          )}
        </GradeCampos>
        {ro && <GraficoAvanco r={r!} e={e} />}
        {o.distribuicao.tipo === 'MANUAL' && <PesosManuais e={e} so={so} />}
      </Bloco>

      <Bloco n={2} titulo="Áreas" subtitulo="Área real de cada ambiente e o coeficiente que converte em área equivalente de custo.">
        <table className="tabela-v2" style={{ maxWidth: 900 }}>
          <thead>
            <tr>
              <th>Ambiente</th>
              <th className="dir">Área real (m²)</th>
              <th className="dir">Coeficiente</th>
              <th className="dir">Área equivalente (m²)</th>
              <th className="dir">% da área real</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {o.areas.map((a, k) => (
              <tr key={k}>
                <td>
                  <input value={a.nome} onChange={(ev) => so((x) => void (x.areas[k].nome = ev.target.value))} />
                </td>
                <td className="dir">
                  <NumInput valor={a.area} agrupar casas={2} largura={100} onChange={(v) => so((x) => void (x.areas[k].area = v ?? 0))} />
                </td>
                <td className="dir">
                  <NumInput valor={a.coeficiente} casas={3} largura={70} onChange={(v) => so((x) => void (x.areas[k].coeficiente = v ?? 0))} />
                </td>
                <td className="dir">{decimal(a.area * a.coeficiente)}</td>
                <td className="dir cinza">{areaTotal ? pct(a.area / areaTotal, 1) : ''}</td>
                <td>
                  <button className="x" title="Remover" onClick={() => so((x) => void x.areas.splice(k, 1))}>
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
                <b>{decimal(areaTotal)}</b>
              </td>
              <td className="dir cinza">{areaTotal ? decimal(areaEq / areaTotal) : ''} médio</td>
              <td className="dir">
                <b>{decimal(areaEq)}</b>
              </td>
              <td className="dir">100%</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <button className="botao leve" onClick={() => so((x) => void x.areas.push({ nome: 'Novo ambiente', area: 0, coeficiente: 1 }))}>
          + ambiente
        </button>
        <GradeCampos colunas={4}>
          <CampoV2
            rotulo="Área privativa"
            dica="m²"
            ajuda="Área vendável. Precisa bater com a soma das unidades da página Produto e VGV."
            calculado={
              Math.abs(o.areaPrivativa - areaProduto) <= 0.005 * Math.max(1, areaProduto) ? (
                'confere com o produto'
              ) : (
                <>
                  produto tem {decimal(areaProduto)} m²{' '}
                  <button className="link-v2" onClick={() => so((x) => void (x.areaPrivativa = Math.round(areaProduto * 100) / 100))}>
                    usar
                  </button>
                </>
              )
            }
          >
            <NumInput valor={o.areaPrivativa} agrupar casas={2} onChange={(v) => so((x) => void (x.areaPrivativa = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Eficiência sobre a área total" leitura ajuda="Área privativa ÷ área real total. Mostra quanto da área construída vira área vendável." calculado={ro ? pct(ro.eficienciaLote, 1) : '—'} />
          <CampoV2 rotulo="Eficiência sobre a área equivalente" leitura ajuda="Área privativa ÷ área equivalente. Quanto maior, menos custo de áreas não vendáveis por m² vendido." calculado={ro ? pct(ro.eficienciaProduto, 1) : '—'} />
          <CampoV2 rotulo="Área total ÷ terreno" leitura ajuda="Quantas vezes a área do terreno foi construída (aproveitamento)." calculado={areaTerreno ? `${decimal(areaTotal / areaTerreno)} ×` : '—'} />
        </GradeCampos>
      </Bloco>

      <Bloco n={3} titulo="Custos da obra" subtitulo="Custo de construção, projetos, infraestrutura, verbas e contingência.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Custo por m² equivalente" dica="R$/m²" ajuda="Custo de construção do m² padrão (coeficiente 1). Ex.: CUB da região ajustado ao padrão do produto." calculado={ro ? `construção ${moeda(ro.custoBase)}` : ''}>
            <NumInput valor={o.custoM2Equivalente} agrupar casas={2} onChange={(v) => so((x) => void (x.custoM2Equivalente = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Projetos" dica="R$/m² de área total" calculado={ro ? `= ${moeda(ro.projetos)}` : ''}>
            <NumInput valor={o.projetosM2AreaTotal} agrupar casas={2} onChange={(v) => so((x) => void (x.projetosM2AreaTotal = v ?? 0))} />
            <PagamentoProprio valor={ro?.projetos ?? 0} c={o.projetosPagamento} mesBase={e.mesBase} onChange={(v) => so((x) => void (x.projetosPagamento = v))} />
          </CampoV2>
          <CampoV2 rotulo="Infraestrutura" dica="R$/m² de terreno" calculado={ro ? `= ${moeda(ro.infra)}` : ''}>
            <NumInput valor={o.infraM2Terreno} agrupar casas={2} onChange={(v) => so((x) => void (x.infraM2Terreno = v ?? 0))} />
            <PagamentoProprio valor={ro?.infra ?? 0} c={o.infraPagamento} mesBase={e.mesBase} onChange={(v) => so((x) => void (x.infraPagamento = v))} />
          </CampoV2>
          <CampoV2 rotulo="Contingência" dica="% dos custos" ajuda="Reserva para imprevistos, distribuída na curva da obra." calculado={ro ? `= ${moeda(ro.contingencia)}` : ''}>
            <NumInput valor={o.contingenciaPct} escala={100} vazioPermitido onChange={(v) => so((x) => void (x.contingenciaPct = v || undefined))} />
          </CampoV2>
        </GradeCampos>

        <div className="subbloco">
          <h4>Verbas</h4>
          <p className="nota">Valores fechados fora do custo por m² (ex.: elevadores, mobiliário, paisagismo). Sem pagamento próprio, seguem a curva da obra.</p>
          {o.verbas.length > 0 && (
            <table className="tabela-v2 compacta" style={{ maxWidth: 900 }}>
              <thead>
                <tr>
                  <th>Verba</th>
                  <th className="dir">Valor (R$)</th>
                  <th>Pagamento</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {o.verbas.map((v, k) => (
                  <tr key={k}>
                    <td>
                      <input value={v.nome} onChange={(ev) => so((x) => void (x.verbas[k].nome = ev.target.value))} />
                    </td>
                    <td className="dir">
                      <NumInput valor={v.valor} agrupar largura={120} onChange={(n) => so((x) => void (x.verbas[k].valor = n ?? 0))} />
                    </td>
                    <td>
                      <PagamentoProprio valor={v.valor} c={v.pagamento} mesBase={e.mesBase} onChange={(c) => so((x) => void (x.verbas[k].pagamento = c))} />
                      {!v.pagamento && <span className="cinza"> segue a curva da obra</span>}
                    </td>
                    <td>
                      <button className="x" title="Remover" onClick={() => so((x) => void x.verbas.splice(k, 1))}>
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button className="botao leve" onClick={() => so((x) => void x.verbas.push({ nome: 'Nova verba', valor: 0 }))}>
            + verba
          </button>
        </div>

        {ro && (
          <div className="subbloco">
            <h4>Composição do custo</h4>
            <table className="tabela-v2" style={{ maxWidth: 980 }}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Como é calculado</th>
                  <th className="dir">Valor</th>
                  <th className="dir">% do custo</th>
                  <th className="dir">R$/m² privativo</th>
                  <th className="dir">% do VGV</th>
                </tr>
              </thead>
              <tbody>
                {custos.map((c) => (
                  <tr key={c.nome}>
                    <td>{c.nome}</td>
                    <td className="cinza">{c.como}</td>
                    <td className="dir">{moeda(c.valor)}</td>
                    <td className="dir">{ro.custoTotal ? pct(c.valor / ro.custoTotal, 1) : '—'}</td>
                    <td className="dir">{o.areaPrivativa ? moeda(c.valor / o.areaPrivativa) : '—'}</td>
                    <td className="dir">{vgv ? pct(c.valor / vgv, 1) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <b>Custo da obra</b>
                  </td>
                  <td className="cinza">{moeda(ro.custoM2Equivalente)}/m² equivalente</td>
                  <td className="dir">
                    <b>{moeda(ro.custoTotal)}</b>
                  </td>
                  <td className="dir">100%</td>
                  <td className="dir">
                    <b>{moeda(ro.custoM2Privativo)}</b>
                  </td>
                  <td className="dir">{vgv ? pct(ro.custoTotal / vgv, 1) : '—'}</td>
                </tr>
              </tfoot>
            </table>
            {correcaoObra > 0.5 && (
              <p className="nota">
                Valores na data-base. A correção pelo índice da obra acrescenta <b>{moeda(correcaoObra)}</b> ao desembolso (ver{' '}
                <button className="link-v2" onClick={() => ir('datas')}>
                  correção monetária
                </button>
                ).
              </p>
            )}
          </div>
        )}
      </Bloco>

      <Bloco n={4} titulo="Taxa de administração" subtitulo="Remuneração da administração da obra (construtora ou incorporadora), paga mês a mês.">
        <div style={{ marginBottom: 12 }}>
          <Segmentado
            valor={o.taxaAdmManual ? 'MANUAL' : 'PCT'}
            opcoes={[
              ['PCT', '% sobre o desembolso da obra'],
              ['MANUAL', 'Valores mês a mês (R$)'],
            ]}
            onChange={(t) => so((x) => void (x.taxaAdmManual = t === 'MANUAL' ? {} : undefined))}
          />
        </div>
        {!o.taxaAdmManual ? (
          <GradeCampos colunas={4}>
            <CampoV2 rotulo="Taxa" dica="% do desembolso" ajuda="Aplicada sobre o desembolso de cada mês da obra, inclusive itens com pagamento próprio." calculado={`= ${moeda(taxaAdmTotal)} no total`}>
              <NumInput valor={o.taxaAdmPctObra} escala={100} onChange={(v) => so((x) => void (x.taxaAdmPctObra = v ?? 0))} />
            </CampoV2>
          </GradeCampos>
        ) : (
          <TabelaMeses valor={o.taxaAdmManual} mesBase={e.mesBase} onChange={(v) => so((x) => void (x.taxaAdmManual = v))} />
        )}
        <div className="indicadores-linha">
          <span>
            Total: <b>{moeda(taxaAdmTotal)}</b>
          </span>
          <span>
            Sobre o custo da obra: <b>{ro?.custoTotal ? pct(taxaAdmTotal / ro.custoTotal, 2) : '—'}</b>
          </span>
          <span>
            Custo da obra com taxa, por m² privativo: <b>{o.areaPrivativa && ro ? moeda((ro.custoTotal + taxaAdmTotal) / o.areaPrivativa) : '—'}</b>
          </span>
        </div>
      </Bloco>

      <Bloco n={5} titulo="Manutenção pós-obra" subtitulo="Reserva para assistência técnica depois da entrega.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Valor" dica="% do custo da obra" calculado={`= ${moeda(manutTotal)}`}>
            <NumInput valor={o.manutencaoPctObra} escala={100} onChange={(v) => so((x) => void (x.manutencaoPctObra = v ?? 0))} />
          </CampoV2>
          <CampoV2 rotulo="Começa" dica="meses após a entrega" ajuda="Usado quando não há mês fixo." calculado={o.manutencaoMes ? 'substituído pelo mês fixo' : data(mesManut)}>
            <NumInput valor={o.manutencaoMesesAposFim} casas={0} onChange={(v) => so((x) => void (x.manutencaoMesesAposFim = Math.max(0, Math.round(v ?? 0))))} />
          </CampoV2>
          <CampoV2 rotulo="Ou em mês fixo" dica="opcional" calculado={o.manutencaoMes ? data(o.manutencaoMes) : 'em branco: conta a partir da entrega'}>
            <NumInput valor={o.manutencaoMes} casas={0} vazioPermitido onChange={(v) => so((x) => void (x.manutencaoMes = v ? Math.round(v) : undefined))} />
          </CampoV2>
          <CampoV2
            rotulo="Parcelas"
            calculado={nManut > 1 ? `${nManut} × ${moeda(manutTotal / nManut)}, até ${rotuloMesLongo(e.mesBase, mesManut + nManut - 1)}` : 'pagamento único'}
          >
            <NumInput valor={o.manutencaoParcelas ?? 1} casas={0} onChange={(v) => so((x) => void (x.manutencaoParcelas = Math.max(1, Math.round(v ?? 1))))} />
          </CampoV2>
        </GradeCampos>
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Custo da obra', valor: ro ? moeda(ro.custoTotal) : '—', nota: vgv && ro ? `${pct(ro.custoTotal / vgv, 1)} do VGV bruto` : '' },
          { rotulo: 'Por m² privativo', valor: ro ? moeda(ro.custoM2Privativo) : '—', nota: ro ? `${moeda(ro.custoM2Equivalente)}/m² equivalente` : '' },
          { rotulo: 'Prazo', valor: `${o.prazoMeses} meses`, nota: `${rotuloMesLongo(e.mesBase, o.mesInicio)} a ${rotuloMesLongo(e.mesBase, mesFim)}` },
          { rotulo: 'Taxa de administração', valor: moeda(taxaAdmTotal) },
          { rotulo: 'Manutenção', valor: moeda(manutTotal), nota: rotuloMesLongo(e.mesBase, mesManut) },
          {
            rotulo: 'Área privativa',
            valor: `${decimal(o.areaPrivativa)} m²`,
            nota: Math.abs(o.areaPrivativa - areaProduto) <= 0.005 * Math.max(1, areaProduto) ? 'confere com o produto' : 'difere do produto',
            estado: Math.abs(o.areaPrivativa - areaProduto) <= 0.005 * Math.max(1, areaProduto) ? 'ok' : 'alerta',
          },
        ]}
      />
    </>
  );
}

/** Curva acumulada do desembolso da obra (% do custo), com barra do mês e dica ao passar o mouse. */
function GraficoAvanco({ r, e }: { r: Resultado; e: Estudo }) {
  const o = e.obra;
  const ro = r.obra;
  const ini = o.mesInicio;
  const fim = o.mesInicio + o.prazoMeses - 1;
  const meses = Array.from({ length: o.prazoMeses }, (_, k) => ini + k);
  const mensal = meses.map((m) => ro.distribuicao[m - 1] ?? 0);
  const acum: number[] = [];
  mensal.reduce((a, x, k) => ((acum[k] = a + x), a + x), 0);
  const valorCurva = soma(ro.fluxoCurva);
  const [foco, setFoco] = useState<number | null>(null);
  const W = 900;
  const H = 200;
  const ml = 40;
  const mb = 24;
  const mt = 10;
  const pw = W - ml - 10;
  const ph = H - mb - mt;
  const bw = pw / meses.length;
  const x = (k: number) => ml + k * bw;
  const yA = (v: number) => mt + ph * (1 - v);
  const linha = acum.map((v, k) => `${k ? 'L' : 'M'}${x(k) + bw / 2},${yA(v)}`).join(' ');
  const passo = Math.ceil(meses.length / 12);
  return (
    <div className="grafico-avanco">
      <div className="grafico-legenda">
        <span>
          <i className="leg-linha" /> desembolso acumulado (% do custo na curva)
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Curva da obra de ${rotuloMes(e.mesBase, ini)} a ${rotuloMes(e.mesBase, fim)}`} onMouseLeave={() => setFoco(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={ml} x2={W - 10} y1={yA(g)} y2={yA(g)} stroke="#eceef4" />
            <text x={ml - 6} y={yA(g) + 4} textAnchor="end" fontSize="11" fill="#8a8fa3">
              {g * 100}%
            </text>
          </g>
        ))}
        {foco !== null && <line x1={x(foco) + bw / 2} x2={x(foco) + bw / 2} y1={mt} y2={mt + ph} stroke="#c9cddb" />}
        <path d={linha} fill="none" stroke="#DA795B" strokeWidth={2} />
        {foco !== null && <circle cx={x(foco) + bw / 2} cy={yA(acum[foco])} r={4} fill="#DA795B" stroke="#fff" strokeWidth={2} />}
        {meses.map((m, k) =>
          k % passo === 0 || k === meses.length - 1 ? (
            <text key={m} x={x(k) + bw / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#8a8fa3">
              {rotuloMes(e.mesBase, m)}
            </text>
          ) : null,
        )}
        {meses.map((_, k) => (
          <rect key={`h${k}`} x={x(k)} y={mt} width={bw} height={ph} fill="transparent" onMouseEnter={() => setFoco(k)} />
        ))}
      </svg>
      <div className="grafico-dica">
        {foco !== null ? (
          <>
            <b>
              mês {meses[foco]} · {rotuloMesLongo(e.mesBase, meses[foco])}
            </b>{' '}
            · no mês {pct(mensal[foco], 1)} ({moeda(mensal[foco] * valorCurva)}) · acumulado {pct(acum[foco], 1)}
          </>
        ) : (
          <span className="cinza">Passe o mouse sobre a curva para ver cada mês.</span>
        )}
      </div>
    </div>
  );
}

function PesosManuais({ e, so }: { e: Estudo; so: (f: (x: Obra) => void) => void }) {
  const d = e.obra.distribuicao;
  if (d.tipo !== 'MANUAL') return null;
  const total = soma(d.pesos) || 1;
  return (
    <div className="subbloco">
      <h4>Desembolso por mês da obra</h4>
      <p className="nota">Digite o peso de cada mês (em % ou em qualquer unidade): o sistema normaliza para somar 100%.</p>
      <div className="pesos-grade">
        {d.pesos.map((p, k) => (
          <label key={k} className="peso-mes">
            <span>
              {k + 1}º · {rotuloMes(e.mesBase, e.obra.mesInicio + k)}
            </span>
            <NumInput valor={p} casas={3} largura={64} onChange={(v) => so((x) => void (x.distribuicao.tipo === 'MANUAL' && (x.distribuicao.pesos[k] = v ?? 0)))} />
            <small>{pct(p / total, 1)}</small>
          </label>
        ))}
      </div>
    </div>
  );
}
