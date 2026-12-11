import { Fragment, useState } from 'react';
import type { LinhaVenda, MapaMensal, PlanoPagamento, Velocidade } from '../../src/motor/tipos';
import type { ResultadoLinha } from '../../src/motor/vendas';
import { moeda, pct } from '../formato';
import { Campo, Escolha, Grade, Lista, Num, NumInput, Pct, Secao, Texto } from '../ui';
import { TabelaMeses } from '../v2/TabelaMeses';
import { novoId, type PropsAba } from './comum';
import { confirmar, pedirTexto } from '../v2/dialogo';

export const planoPadrao = (): PlanoPagamento => ({
  sinalPct: 0.2,
  mensaisPct: 0.3,
  semestraisPct: 0,
  anuaisPct: 0,
  repasseMesesAposObra: 3,
  contagemIntermediarias: 'PRAZO_RESTANTE',
});

function EditorPlano({ p, onChange }: { p: PlanoPagamento; onChange: (p: PlanoPagamento) => void }) {
  const comps: [string, 'mensaisPct' | 'trimestraisPct' | 'semestraisPct' | 'anuaisPct', 'mensais' | 'trimestrais' | 'semestrais' | 'anuais'][] = [
    ['Mensais', 'mensaisPct', 'mensais'],
    ['Trimestrais', 'trimestraisPct', 'trimestrais'],
    ['Semestrais', 'semestraisPct', 'semestrais'],
    ['Anuais', 'anuaisPct', 'anuais'],
  ];
  const alocado = p.sinalPct + p.mensaisPct + (p.trimestraisPct ?? 0) + p.semestraisPct + p.anuaisPct + (p.baloes ?? []).reduce((a, b) => a + b.pct, 0);
  const baloesMapa: MapaMensal = Object.fromEntries((p.baloes ?? []).map((b) => [b.mes, b.pct]));
  return (
    <div className="plano">
      <table className="tabela compacta">
        <thead>
          <tr>
            <th>Componente</th>
            <th>% do valor</th>
            <th title="Vazio = parcelas mensais até o fim da obra (ou intermediárias que couberem)">Nº de parcelas</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Sinal (mês da venda)</td>
            <td>
              <NumInput valor={p.sinalPct} escala={100} largura={70} onChange={(v) => onChange({ ...p, sinalPct: v ?? 0 })} />
            </td>
            <td className="cinza">1</td>
          </tr>
          {comps.map(([nome, kPct, kN]) => (
            <tr key={kPct}>
              <td>{nome}</td>
              <td>
                <NumInput valor={p[kPct] ?? 0} escala={100} largura={70} onChange={(v) => onChange({ ...p, [kPct]: v ?? 0 })} />
              </td>
              <td>
                <NumInput
                  valor={p.nParcelas?.[kN]}
                  largura={60}
                  vazioPermitido
                  onChange={(v) => onChange({ ...p, nParcelas: { ...p.nParcelas, [kN]: v === undefined ? undefined : Math.round(v) } })}
                />
                {p.nParcelas?.[kN] === undefined && <span className="cinza"> até a entrega</span>}
              </td>
            </tr>
          ))}
          <tr>
            <td>Repasse (resto)</td>
            <td className={alocado > 1 + 1e-9 ? 'alerta' : ''}>{pct(Math.max(0, 1 - alocado), 2)}</td>
            <td>
              <NumInput valor={p.repasseParcelas ?? 1} largura={60} onChange={(v) => onChange({ ...p, repasseParcelas: Math.max(1, Math.round(v ?? 1)) })} />
            </td>
          </tr>
        </tbody>
      </table>
      <div>
        <Grade>
          <Num rotulo="Repasse: meses após a obra" valor={p.repasseMesesAposObra} onChange={(v) => onChange({ ...p, repasseMesesAposObra: v })} />
          <Escolha
            rotulo="Limite das parcelas"
            valor={p.limite ?? 'LIVRE'}
            opcoes={[
              ['LIVRE', 'Livre'],
              ['FIM_OBRA', 'Até a entrega (excedente vai ao repasse)'],
            ]}
            onChange={(v) => onChange({ ...p, limite: v })}
          />
          <Num rotulo="Carência" sufixo="meses" valor={p.carenciaMeses ?? 0} onChange={(v) => onChange({ ...p, carenciaMeses: v || undefined })} />
          <Escolha
            rotulo="Contagem das intermediárias"
            valor={p.contagemIntermediarias}
            opcoes={[
              ['PRAZO_RESTANTE', 'Prazo até a entrega'],
              ['LEGADO_PLANILHA', 'Regra antiga da planilha'],
            ]}
            onChange={(v) => onChange({ ...p, contagemIntermediarias: v })}
          />
          <Pct
            rotulo="Comissão do plano"
            valor={p.comissao?.pct ?? 0}
            onChange={(v) => onChange({ ...p, comissao: v ? { pct: v, forma: p.comissao?.forma ?? 'VENDA' } : undefined })}
          />
          {p.comissao && (
            <Escolha
              rotulo="Comissão paga"
              valor={p.comissao.forma}
              opcoes={[
                ['VENDA', 'No mês da venda'],
                ['RECEBIMENTO', 'Conforme recebimento'],
              ]}
              onChange={(v) => onChange({ ...p, comissao: { ...p.comissao!, forma: v } })}
            />
          )}
        </Grade>
        <Campo rotulo="Balões (mês do fluxo e % do valor)">
          <TabelaMeses
            valor={baloesMapa}
            percentual
            mesBase=""
            onChange={(m) =>
              onChange({
                ...p,
                baloes: Object.entries(m).map(([mes, v]) => ({ mes: Number(mes), pct: v })),
              })
            }
          />
        </Campo>
      </div>
    </div>
  );
}

function EditorVelocidade({ v, onChange, mesBase }: { v: Velocidade; onChange: (v: Velocidade) => void; mesBase: string }) {
  return (
    <div className="duas">
      <Campo rotulo="Vendas (% das unidades da linha)">
        <TabelaMeses valor={v.vendasPct} percentual mesBase={mesBase} onChange={(m) => onChange({ ...v, vendasPct: m })} />
      </Campo>
      <Campo rotulo="Distratos (% das unidades da linha)">
        <TabelaMeses valor={v.distratosPct} percentual mesBase={mesBase} onChange={(m) => onChange({ ...v, distratosPct: m })} />
      </Campo>
    </div>
  );
}

export function EditorLinha({ l, setL, rl, e, planos, velocidades }: {
  l: LinhaVenda;
  setL: (l: LinhaVenda) => void;
  rl: ResultadoLinha | undefined;
  e: PropsAba['e'];
  planos: Record<string, PlanoPagamento>;
  velocidades: Record<string, Velocidade>;
}) {
            return (
              <>
                <Grade>
                  <Texto rotulo="Nome" valor={l.nome} largura={260} onChange={(v) => setL({ ...l, nome: v })} />
                  <Escolha
                    rotulo="Unidades"
                    valor={l.unidades === 'RESTANTE' ? 'RESTANTE' : 'LISTA'}
                    opcoes={[
                      ['LISTA', 'Escolhidas'],
                      ['RESTANTE', 'Todas as restantes'],
                    ]}
                    onChange={(t) => setL({ ...l, unidades: t === 'RESTANTE' ? 'RESTANTE' : [] })}
                  />
                  <Pct rotulo="Desconto" valor={l.desconto} onChange={(v) => setL({ ...l, desconto: v })} />
                  <Escolha
                    rotulo="Plano de pagamento"
                    valor={typeof l.plano === 'string' ? l.plano : '__proprio'}
                    opcoes={[['__proprio', 'Próprio da linha'], ...Object.keys(planos).map((k) => [k, `Catálogo: ${k}`] as [string, string])]}
                    onChange={(k) => setL({ ...l, plano: k === '__proprio' ? (typeof l.plano === 'string' ? { ...planos[l.plano] } : l.plano) : k })}
                  />
                  <Escolha
                    rotulo="Velocidade"
                    valor={typeof l.velocidade === 'string' ? l.velocidade : '__propria'}
                    opcoes={[['__propria', 'Própria da linha'], ...Object.keys(velocidades).map((k) => [k, `Catálogo: ${k}`] as [string, string])]}
                    onChange={(k) =>
                      setL({ ...l, velocidade: k === '__propria' ? (typeof l.velocidade === 'string' ? { ...velocidades[l.velocidade] } : l.velocidade) : k })
                    }
                  />
                </Grade>
                {l.unidades !== 'RESTANTE' && (
                  <Campo rotulo="Unidades da linha">
                    <div className="unidades">
                      {(l.unidades as Exclude<LinhaVenda['unidades'], 'RESTANTE'>).map((u) => {
                        const lista = l.unidades as Exclude<LinhaVenda['unidades'], 'RESTANTE'>;
                        const tp = e.mix.find((t) => t.id === u.tipologiaId);
                        return (
                          <span key={u.tipologiaId} className="unid">
                            <NumInput
                              valor={u.quantidade}
                              largura={44}
                              onChange={(n) =>
                                setL({ ...l, unidades: lista.map((x) => (x.tipologiaId === u.tipologiaId ? { ...x, quantidade: n ?? 0 } : x)).filter((x) => x.quantidade > 0) })
                              }
                            />
                            {tp ? tp.nome : <span className="alerta">tipologia {u.tipologiaId} não existe</span>}
                            {tp && <span className="cinza">(de {tp.quantidade})</span>}
                          </span>
                        );
                      })}
                      <select
                        value=""
                        onChange={(ev) => {
                          const lista = l.unidades as Exclude<LinhaVenda['unidades'], 'RESTANTE'>;
                          if (ev.target.value) setL({ ...l, unidades: [...lista, { tipologiaId: ev.target.value, quantidade: 1 }] });
                        }}
                      >
                        <option value="">+ tipologia…</option>
                        {e.mix
                          .filter((t) => !(l.unidades as Exclude<LinhaVenda['unidades'], 'RESTANTE'>).some((u) => u.tipologiaId === t.id))
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nome}
                            </option>
                          ))}
                      </select>
                    </div>
                  </Campo>
                )}
                {typeof l.plano !== 'string' && <EditorPlano p={l.plano} onChange={(p) => setL({ ...l, plano: p })} />}
                {typeof l.velocidade !== 'string' && <EditorVelocidade v={l.velocidade} mesBase={e.mesBase} onChange={(v) => setL({ ...l, velocidade: v })} />}
                {rl && (
                  <p className="resumo">
                    Tabela {moeda(rl.vgvTabela)} − permuta rateada {moeda(rl.permutaRateada)} − desconto {moeda(rl.desconto)} = <b>à venda {moeda(rl.vgvAVenda)}</b> ·
                    vendido {pct(rl.fracaoVendida, 1)} · repasse no mês {rl.mesRepasse}
                  </p>
                )}
              </>
            );
}

export const resumoPlano = (p: PlanoPagamento) =>
  [
    `sinal ${pct(p.sinalPct, 0)}`,
    p.mensaisPct ? `mensais ${pct(p.mensaisPct, 0)}${p.nParcelas?.mensais ? ` em ${p.nParcelas.mensais}×` : ''}` : '',
    p.trimestraisPct ? `trim. ${pct(p.trimestraisPct, 0)}` : '',
    p.semestraisPct ? `sem. ${pct(p.semestraisPct, 0)}` : '',
    p.anuaisPct ? `anuais ${pct(p.anuaisPct, 0)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

export function Vendas({ e, set, r }: PropsAba) {
  const [aberta, setAberta] = useState<number | null>(null);
  const planos = e.catalogos?.planos ?? {};
  const velocidades = e.catalogos?.velocidades ?? {};
  const novaLinha = (): LinhaVenda => ({
    id: novoId('linha'),
    nome: 'Nova linha',
    unidades: [],
    desconto: 0,
    plano: planoPadrao(),
    velocidade: { vendasPct: {}, distratosPct: {} },
  });
  return (
    <>
      <Secao
        titulo="Linhas de venda"
        nota="Cada linha agrupa unidades com o mesmo plano de pagamento e a mesma velocidade. Uma linha pode ficar com as unidades restantes. Clique numa linha para editar."
        acoes={
          <button
            className="botao leve"
            onClick={() => {
              set((d) => void d.vendas.linhas.push(novaLinha()));
              setAberta(e.vendas.linhas.length);
            }}
          >
            + linha de venda
          </button>
        }
      >
        <table className="tabela linhas">
          <thead>
            <tr>
              <th>Linha</th>
              <th>Unidades</th>
              <th>Plano</th>
              <th>Vendas</th>
              <th className="dir">À venda</th>
              <th className="dir">Vendido</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {e.vendas.linhas.map((l, i) => {
              const rl = r?.vendas.linhas[i];
              const pl = typeof l.plano === 'string' ? planos[l.plano] : l.plano;
              const vel = typeof l.velocidade === 'string' ? velocidades[l.velocidade] : l.velocidade;
              const mesesVenda = vel ? Object.keys(vel.vendasPct).map(Number).filter((m) => vel.vendasPct[m]) : [];
              return (
                <Fragment key={l.id}>
                  <tr className={`clicavel ${aberta === i ? 'aberta' : ''}`} onClick={() => setAberta(aberta === i ? null : i)}>
                    <td>
                      {aberta === i ? '▾ ' : '▸ '}
                      {l.nome}
                    </td>
                    <td>{l.unidades === 'RESTANTE' ? 'restantes' : l.unidades.reduce((a, u) => a + u.quantidade, 0)}</td>
                    <td className="cinza">{typeof l.plano === 'string' ? l.plano : pl ? resumoPlano(pl) : '?'}</td>
                    <td className="cinza">
                      {typeof l.velocidade === 'string' ? `${l.velocidade} · ` : ''}
                      {mesesVenda.length ? `meses ${Math.min(...mesesVenda)} a ${Math.max(...mesesVenda)}` : 'sem vendas'}
                    </td>
                    <td className="dir">{rl ? moeda(rl.vgvAVenda) : ''}</td>
                    <td className={`dir ${rl && Math.abs(rl.fracaoVendida - 1) > 1e-4 ? 'alerta' : ''}`}>{rl ? pct(rl.fracaoVendida, 1) : ''}</td>
                    <td>
                      <button
                        className="x"
                        title="Remover"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          void confirmar(`Remover a linha "${l.nome}"?`, { confirmar: 'Remover', perigo: true, texto: 'Dá para desfazer com Ctrl+Z.' }).then((ok) => {
                            if (!ok) return;
                            set((d) => void d.vendas.linhas.splice(i, 1));
                            setAberta(null);
                          });
                        }}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                  {aberta === i && (
                    <tr className="editor">
                      <td colSpan={7}>
                        <EditorLinha
                          l={l}
                          setL={(nl) => set((d) => void (d.vendas.linhas[i] = nl))}
                          rl={rl}
                          e={e}
                          planos={planos}
                          velocidades={velocidades}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          {r && (
            <tfoot>
              <tr>
                <td>Total</td>
                <td></td>
                <td></td>
                <td></td>
                <td className="dir">{moeda(r.vendas.vgvPadrao)}</td>
                <td className="dir">{pct(r.vendas.fracaoVendida, 1)}</td>
                <td></td>
              </tr>
            </tfoot>
          )}
        </table>
      </Secao>

      <VendasExtras e={e} set={set} r={r} />
    </>
  );
}

/** Catálogos, vendas personalizadas e distrato: ferramentas de apoio da etapa de vendas. */
export function VendasExtras({ e, set }: PropsAba) {
  const planos = e.catalogos?.planos ?? {};
  const velocidades = e.catalogos?.velocidades ?? {};
  return (
    <>
      <Secao titulo="Catálogo de planos de pagamento" nota="Planos reutilizáveis: escolha-os pelo nome nas linhas de venda.">
        {Object.entries(planos).map(([k, p]) => (
          <div className="item" key={k}>
            <div className="corpo">
              <Grade>
                <Campo rotulo="Nome">
                  <span className="valor">{k}</span>
                </Campo>
              </Grade>
              <EditorPlano p={p} onChange={(np) => set((d) => void (d.catalogos!.planos![k] = np))} />
            </div>
            <button
              className="x"
              title="Remover"
              onClick={() =>
                set((d) => {
                  delete d.catalogos!.planos![k];
                  d.vendas.linhas.forEach((l) => {
                    if (l.plano === k) l.plano = { ...p };
                  });
                })
              }
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="botao leve"
          onClick={async () => {
            const nome = await pedirTexto({ titulo: 'Novo plano no catálogo', rotulo: 'Nome do plano', dica: 'Ex.: 30/70', confirmar: 'Criar' });
            if (nome) set((d) => void (((d.catalogos ??= {}).planos ??= {})[nome] = planoPadrao()));
          }}
        >
          + plano no catálogo
        </button>
      </Secao>

      <Secao titulo="Catálogo de velocidades">
        {Object.entries(velocidades).map(([k, v]) => (
          <div className="item" key={k}>
            <div className="corpo">
              <Campo rotulo="Nome">
                <span className="valor">{k}</span>
              </Campo>
              <EditorVelocidade v={v} mesBase={e.mesBase} onChange={(nv) => set((d) => void (d.catalogos!.velocidades![k] = nv))} />
            </div>
            <button
              className="x"
              onClick={() =>
                set((d) => {
                  delete d.catalogos!.velocidades![k];
                  d.vendas.linhas.forEach((l) => {
                    if (l.velocidade === k) l.velocidade = { ...v };
                  });
                })
              }
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="botao leve"
          onClick={async () => {
            const nome = await pedirTexto({ titulo: 'Nova velocidade no catálogo', rotulo: 'Nome da velocidade', dica: 'Ex.: lançamento em 6 meses', confirmar: 'Criar' });
            if (nome) set((d) => void (((d.catalogos ??= {}).velocidades ??= {})[nome] = { vendasPct: {}, distratosPct: {} }));
          }}
        >
          + velocidade no catálogo
        </button>
      </Secao>

      <Secao titulo="Vendas personalizadas" nota="Unidades específicas vendidas com desconto e recebimento próprio (ex.: pré-lançamento para investidor).">
        <Lista
          itens={e.vendas.personalizadas}
          onChange={(v) => set((d) => void (d.vendas.personalizadas = v))}
          novo={() => ({ tipologiaId: e.mix[0]?.id ?? '', quantidade: 1, desconto: 0, recebimento: {} })}
          rotuloNovo="venda personalizada"
          render={(p, setP) => (
            <>
              <Grade>
                <Escolha rotulo="Tipologia" valor={p.tipologiaId} opcoes={e.mix.map((t) => [t.id, t.nome] as [string, string])} onChange={(v) => setP({ ...p, tipologiaId: v })} />
                <Num rotulo="Unidades" valor={p.quantidade} onChange={(v) => setP({ ...p, quantidade: v })} />
                <Pct rotulo="Desconto" valor={p.desconto} onChange={(v) => setP({ ...p, desconto: v })} />
              </Grade>
              <Campo rotulo="Recebimento (% do valor com desconto)">
                <TabelaMeses valor={p.recebimento} percentual mesBase={e.mesBase} onChange={(m) => setP({ ...p, recebimento: m })} />
              </Campo>
            </>
          )}
        />
      </Secao>

      <Secao titulo="Distrato">
        <Grade>
          <Pct
            rotulo="Custo do distrato"
            dica="Fração do valor distratado que vira custo (multa, devolução)."
            valor={e.vendas.custoDistratoPct}
            onChange={(v) => set((d) => void (d.vendas.custoDistratoPct = v))}
          />
        </Grade>
      </Secao>
    </>
  );
}
