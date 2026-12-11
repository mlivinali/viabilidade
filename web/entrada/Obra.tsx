import type { Distribuicao, Verba } from '../../src/motor/tipos';
import { decimal, moeda, pct, rotuloMes } from '../formato';
import { Campo, Escolha, Grade, Lista, Moeda, Num, NumInput, NumOpc, Pct, Secao } from '../ui';
import { TabelaMeses } from '../v2/TabelaMeses';
import type { PropsAba } from './comum';

export function Obra({ e, set, r }: PropsAba) {
  const o = e.obra;
  const ro = r?.obra;
  const so = (f: (x: typeof o) => void) => set((d) => f(d.obra));
  return (
    <>
      <Secao titulo="Prazo e curva">
        <Grade>
          <Num rotulo="Mês de início" valor={o.mesInicio} onChange={(v) => so((x) => void (x.mesInicio = v))} />
          <Num rotulo="Prazo" sufixo="meses" valor={o.prazoMeses} onChange={(v) => so((x) => void (x.prazoMeses = v))} />
          <Campo rotulo="Período">
            <span className="valor">
              {rotuloMes(e.mesBase, o.mesInicio)} a {rotuloMes(e.mesBase, o.mesInicio + o.prazoMeses - 1)}
            </span>
          </Campo>
          <Escolha
            rotulo="Distribuição"
            valor={o.distribuicao.tipo}
            opcoes={[
              ['LINEAR', 'Linear'],
              ['CURVA_S', 'Curva S'],
              ['MANUAL', 'Manual'],
            ]}
            onChange={(t) =>
              so(
                (x) =>
                  void (x.distribuicao = (t === 'LINEAR' ? { tipo: t } : t === 'CURVA_S' ? { tipo: t, expoente: 2 } : { tipo: t, pesos: new Array(x.prazoMeses).fill(1) }) as Distribuicao),
              )
            }
          />
          {o.distribuicao.tipo === 'CURVA_S' && (
            <Num
              rotulo="Expoente da curva"
              dica="1 = linear; 2 a 3 = curva S típica"
              valor={o.distribuicao.expoente}
              onChange={(v) => so((x) => void (x.distribuicao = { tipo: 'CURVA_S', expoente: v }))}
            />
          )}
        </Grade>
        {o.distribuicao.tipo === 'MANUAL' && (
          <Campo rotulo="Pesos por mês da obra (normalizados)">
            <div className="unidades">
              {o.distribuicao.pesos.map((p, i) => (
                <span key={i} className="unid">
                  <span className="cinza">{i + 1}</span>
                  <NumInput
                    valor={p}
                    largura={48}
                    onChange={(v) =>
                      so((x) => {
                        if (x.distribuicao.tipo === 'MANUAL') x.distribuicao.pesos[i] = v ?? 0;
                      })
                    }
                  />
                </span>
              ))}
            </div>
          </Campo>
        )}
      </Secao>

      <Secao titulo="Áreas" nota="Inclua a área privativa como uma das linhas. Coeficiente = equivalência de custo da área.">
        <table className="tabela">
          <thead>
            <tr>
              <th>Ambiente</th>
              <th>Área real (m²)</th>
              <th>Coeficiente</th>
              <th className="dir">Área equivalente</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {o.areas.map((a, i) => (
              <tr key={i}>
                <td>
                  <input value={a.nome} style={{ width: 280 }} onChange={(ev) => so((x) => void (x.areas[i].nome = ev.target.value))} />
                </td>
                <td>
                  <NumInput valor={a.area} largura={90} onChange={(v) => so((x) => void (x.areas[i].area = v ?? 0))} />
                </td>
                <td>
                  <NumInput valor={a.coeficiente} largura={60} onChange={(v) => so((x) => void (x.areas[i].coeficiente = v ?? 0))} />
                </td>
                <td className="dir">{decimal(a.area * a.coeficiente)}</td>
                <td>
                  <button className="x" onClick={() => so((x) => void x.areas.splice(i, 1))}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>
                <button className="botao leve" onClick={() => so((x) => void x.areas.push({ nome: 'Nova área', area: 0, coeficiente: 1 }))}>
                  + área
                </button>
              </td>
              <td>{ro && decimal(ro.areaTotal)}</td>
              <td></td>
              <td className="dir">{ro && decimal(ro.areaEquivalente)}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
        <Grade>
          <Num
            rotulo="Área privativa"
            sufixo="m²"
            valor={o.areaPrivativa}
            dica="Usada nos indicadores de custo por m² privativo. Deve bater com o mix."
            onChange={(v) => so((x) => void (x.areaPrivativa = v))}
          />
          {r && (
            <Campo rotulo="Área privativa do mix">
              <span className="valor">{decimal(r.mix.areaPrivativa)} m²</span>
            </Campo>
          )}
        </Grade>
      </Secao>

      <Secao titulo="Custos">
        <Grade>
          <Moeda rotulo="Custo por m² equivalente" valor={o.custoM2Equivalente} onChange={(v) => so((x) => void (x.custoM2Equivalente = v))} />
          <Moeda rotulo="Projetos por m² (área total)" valor={o.projetosM2AreaTotal} onChange={(v) => so((x) => void (x.projetosM2AreaTotal = v))} />
          <Moeda rotulo="Infraestrutura por m² de terreno" valor={o.infraM2Terreno} onChange={(v) => so((x) => void (x.infraM2Terreno = v))} />
        </Grade>
        <h4>Verbas</h4>
        <table className="tabela">
          <thead>
            <tr>
              <th>Item</th>
              <th>Valor (R$)</th>
              <th>Pagamento</th>
              <th>Mês inicial</th>
              <th>Parcelas</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {o.verbas.map((v, i) => {
              const setV = (n: Verba) => so((x) => void (x.verbas[i] = n));
              return (
                <tr key={i}>
                  <td>
                    <input value={v.nome} style={{ width: 300 }} onChange={(ev) => setV({ ...v, nome: ev.target.value })} />
                  </td>
                  <td>
                    <NumInput valor={v.valor} casas={2} onChange={(n) => setV({ ...v, valor: n ?? 0 })} />
                  </td>
                  <td>
                    <select value={v.pagamento ? 'PROPRIO' : 'CURVA'} onChange={(ev) => setV({ ...v, pagamento: ev.target.value === 'PROPRIO' ? { mesInicio: o.mesInicio, nParcelas: 1 } : undefined })}>
                      <option value="CURVA">Junto com a obra</option>
                      <option value="PROPRIO">Parcelas próprias</option>
                    </select>
                  </td>
                  <td>{v.pagamento && <NumInput valor={v.pagamento.mesInicio} largura={56} onChange={(n) => setV({ ...v, pagamento: { ...v.pagamento!, mesInicio: n ?? 1 } })} />}</td>
                  <td>{v.pagamento && <NumInput valor={v.pagamento.nParcelas} largura={56} onChange={(n) => setV({ ...v, pagamento: { ...v.pagamento!, nParcelas: n ?? 1 } })} />}</td>
                  <td>
                    <button className="x" title="Remover" onClick={() => so((x) => void x.verbas.splice(i, 1))}>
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
                <button className="botao leve" onClick={() => so((x) => void x.verbas.push({ nome: 'Nova verba', valor: 0 }))}>
                  + verba
                </button>
              </td>
              <td className="dir">{ro && moeda(ro.verbas)}</td>
              <td colSpan={4}></td>
            </tr>
          </tfoot>
        </table>
        {ro && (
          <p className="resumo">
            Base {moeda(ro.custoBase)} + projetos {moeda(ro.projetos)} + infraestrutura {moeda(ro.infra)} + verbas {moeda(ro.verbas)} ={' '}
            <b>{moeda(ro.custoTotal)}</b> · {moeda(ro.custoM2Equivalente)}/m² equiv. · {moeda(ro.custoM2Privativo)}/m² privativo · eficiência{' '}
            {pct(ro.eficienciaProduto, 1)}
            {r && <> · {pct(ro.custoTotal / r.mix.vgvBruto, 1)} do VGV</>}
          </p>
        )}
      </Secao>

      <Secao titulo="Administração e manutenção">
        <Grade>
          <Pct rotulo="Taxa de administração" valor={o.taxaAdmPctObra} dica="Sobre o desembolso mensal da obra" onChange={(v) => so((x) => void (x.taxaAdmPctObra = v))} />
          <Escolha
            rotulo="Lançamento da taxa"
            valor={o.taxaAdmManual ? 'MANUAL' : 'PCT'}
            opcoes={[
              ['PCT', '% do desembolso da obra'],
              ['MANUAL', 'Cronograma manual (R$)'],
            ]}
            onChange={(t) => so((x) => void (x.taxaAdmManual = t === 'MANUAL' ? {} : undefined))}
          />
          <Pct rotulo="Manutenção pós-obra" valor={o.manutencaoPctObra} dica="Sobre o custo total da obra" onChange={(v) => so((x) => void (x.manutencaoPctObra = v))} />
          <Num rotulo="Manutenção: meses após a obra" valor={o.manutencaoMesesAposFim} onChange={(v) => so((x) => void (x.manutencaoMesesAposFim = v))} />
          <NumOpc rotulo="ou mês fixo" valor={o.manutencaoMes} onChange={(v) => so((x) => void (x.manutencaoMes = v))} />
        </Grade>
        {o.taxaAdmManual && <TabelaMeses valor={o.taxaAdmManual} mesBase={e.mesBase} onChange={(v) => so((x) => void (x.taxaAdmManual = v))} />}
      </Secao>
    </>
  );
}
