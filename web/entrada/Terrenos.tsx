import type { Permuta, Terreno } from '../../src/motor/tipos';
import { moeda } from '../formato';
import { Campo, Escolha, Grade, Lista, Moeda, Num, NumInput, Pct, Secao, Texto } from '../ui';
import { novoId, type PropsAba } from './comum';

const novoTerreno = (): Terreno => ({
  id: novoId('terreno'),
  nome: 'Terreno',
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

export function Terrenos({ e, set, r }: PropsAba) {
  return (
    <Secao titulo="Terrenos" nota="Cada terreno (ou proprietário) tem aquisição, permuta e cronograma próprios.">
      <Lista
        itens={e.terrenos}
        onChange={(v) => set((d) => void (d.terrenos = v))}
        novo={novoTerreno}
        rotuloNovo="terreno"
        render={(t, setT) => {
          const res = r?.terreno.itens.find((x) => x.id === t.id);
          const p = t.permuta;
          return (
            <>
              <Grade>
                <Texto rotulo="Nome" valor={t.nome} onChange={(v) => setT({ ...t, nome: v })} />
                <Num rotulo="Área" sufixo="m²" valor={t.area} onChange={(v) => setT({ ...t, area: v })} />
                <Moeda rotulo="Valor por m²" valor={t.valorM2} onChange={(v) => setT({ ...t, valorM2: v })} />
                <Moeda rotulo="Valor venal por m² (ITBI)" valor={t.valorM2Itbi} onChange={(v) => setT({ ...t, valorM2Itbi: v })} />
                <Pct rotulo="ITBI + registro" valor={t.aliquotaItbiRegistro} onChange={(v) => setT({ ...t, aliquotaItbiRegistro: v })} />
                <Moeda rotulo="Outorga" valor={t.outorga} onChange={(v) => setT({ ...t, outorga: v })} />
                <Pct rotulo="Comissão sobre o terreno" valor={t.comissaoTerrenoPct} onChange={(v) => setT({ ...t, comissaoTerrenoPct: v })} />
              </Grade>
              <Grade>
                <Escolha
                  rotulo="Aquisição"
                  valor={t.aquisicao}
                  opcoes={[
                    ['COMPRA', 'Compra'],
                    ['PERMUTA', 'Permuta'],
                    ['MISTA', 'Mista (dinheiro + permuta)'],
                  ]}
                  onChange={(v) => setT({ ...t, aquisicao: v })}
                />
                {t.aquisicao === 'MISTA' && <Moeda rotulo="Parte em dinheiro" valor={t.valorDinheiroMista} onChange={(v) => setT({ ...t, valorDinheiroMista: v })} />}
                {t.aquisicao !== 'COMPRA' && (
                  <>
                    <Escolha
                      rotulo="Tipo de permuta"
                      valor={p.tipo}
                      opcoes={[
                        ['NENHUMA', 'Nenhuma'],
                        ['FISICA_PCT_VGV', 'Física: % do VGV'],
                        ['FISICA_UNIDADES', 'Física: unidades do mix'],
                        ['FISICA_AREA', 'Física: área privativa'],
                        ['FINANCEIRA', 'Financeira: % das vendas'],
                      ]}
                      onChange={(v) => setT({ ...t, permuta: permutaPadrao(v) })}
                    />
                    <Pct rotulo="Comissão sobre a permuta" valor={t.comissaoPermutaPct} onChange={(v) => setT({ ...t, comissaoPermutaPct: v })} />
                  </>
                )}
                {t.aquisicao !== 'COMPRA' && p.tipo === 'FISICA_PCT_VGV' && (
                  <Pct rotulo="% do VGV bruto" valor={p.pct} onChange={(v) => setT({ ...t, permuta: { ...p, pct: v } })} />
                )}
                {t.aquisicao !== 'COMPRA' && p.tipo === 'FISICA_AREA' && (
                  <Num rotulo="Área privativa permutada" sufixo="m²" valor={p.areaPrivativa} onChange={(v) => setT({ ...t, permuta: { ...p, areaPrivativa: v } })} />
                )}
                {t.aquisicao !== 'COMPRA' && p.tipo === 'FINANCEIRA' && (
                  <>
                    <Pct rotulo="% das vendas" valor={p.pct} onChange={(v) => setT({ ...t, permuta: { ...p, pct: v } })} />
                    <Escolha
                      rotulo="Base"
                      valor={p.base}
                      opcoes={[
                        ['VGV_BRUTO', 'VGV bruto'],
                        ['VGV_LIQUIDO', 'VGV líquido'],
                      ]}
                      onChange={(v) => setT({ ...t, permuta: { ...p, base: v } })}
                    />
                    <Moeda rotulo="Mínimo garantido" valor={p.minimo} onChange={(v) => setT({ ...t, permuta: { ...p, minimo: v } })} />
                  </>
                )}
              </Grade>
              {t.aquisicao !== 'COMPRA' && p.tipo === 'FISICA_UNIDADES' && (
                <Campo rotulo="Unidades permutadas">
                  <div className="unidades">
                    {e.mix.map((tp) => {
                      const q = p.unidades.find((u) => u.tipologiaId === tp.id)?.quantidade ?? 0;
                      return (
                        <span key={tp.id} className="unid">
                          <NumInput
                            valor={q}
                            largura={44}
                            onChange={(n) =>
                              setT({
                                ...t,
                                permuta: {
                                  ...p,
                                  unidades: [...p.unidades.filter((u) => u.tipologiaId !== tp.id), ...(n ? [{ tipologiaId: tp.id, quantidade: n }] : [])],
                                },
                              })
                            }
                          />
                          {tp.nome}
                        </span>
                      );
                    })}
                  </div>
                </Campo>
              )}
              <Grade>
                <Num rotulo="Mês da entrada" valor={t.pagamento.mesEntrada} onChange={(v) => setT({ ...t, pagamento: { ...t.pagamento, mesEntrada: v } })} />
                <Moeda
                  rotulo="Valor da entrada"
                  dica="Vazio = custo inteiro na entrada"
                  valor={t.pagamento.valorEntrada}
                  onChange={(v) => setT({ ...t, pagamento: { ...t.pagamento, valorEntrada: v || undefined } })}
                />
                <Num rotulo="Parcelas do saldo" valor={t.pagamento.nParcelas} onChange={(v) => setT({ ...t, pagamento: { ...t.pagamento, nParcelas: v } })} />
                <Num rotulo="Mês da 1ª parcela" valor={t.pagamento.mesPrimeiraParcela} onChange={(v) => setT({ ...t, pagamento: { ...t.pagamento, mesPrimeiraParcela: v } })} />
              </Grade>
              {res && (
                <p className="resumo">
                  Valor comercial {moeda(res.valorComercial)} · ITBI e registro {moeda(res.itbiRegistro)} · comissões{' '}
                  {moeda(res.comissaoTerreno + res.comissaoPermuta)} · pago no cronograma <b>{moeda(res.custoCaixa)}</b>
                  {r && r.mix.permutaPorTerreno[t.id] ? <> · permuta física {moeda(r.mix.permutaPorTerreno[t.id])}</> : null}
                </p>
              )}
            </>
          );
        }}
      />
    </Secao>
  );
}
