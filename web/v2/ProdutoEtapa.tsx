import type { Resultado } from '../../src/motor/calcular';
import type { Estudo, Tipologia } from '../../src/motor/tipos';
import { decimal, inteiro, moeda, pct } from '../formato';
import { NumInput } from '../ui';
import { novoId } from '../entrada/comum';
import { confirmar } from './dialogo';
import { ETAPAS, type IdEtapa } from './etapas';
import { Bloco, CabecalhoEtapa, ComoFunciona, Conferencia, RessalvasDaEtapa } from './moldura';
import { familia } from './VisaoGeral';
import { TabelaUnidades } from './TabelaUnidades';

type Props = { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null; ir: (id: IdEtapa) => void };

/** Unidades de cada tipologia já destinadas: linhas de venda explícitas e vendas personalizadas. */
function destinoDasUnidades(e: Estudo, r: Resultado | null) {
  const temRestante = e.vendas.linhas.some((l) => l.unidades === 'RESTANTE');
  const explicitas: Record<string, number> = {};
  for (const l of e.vendas.linhas)
    if (l.unidades !== 'RESTANTE') for (const u of l.unidades) explicitas[u.tipologiaId] = (explicitas[u.tipologiaId] ?? 0) + u.quantidade;
  const personalizadas: Record<string, number> = {};
  for (const p of e.vendas.personalizadas) personalizadas[p.tipologiaId] = (personalizadas[p.tipologiaId] ?? 0) + p.quantidade;
  return e.mix.map((t) => {
    const permuta = r?.mix.unidadesPermutadas[t.id] ?? 0;
    const pers = personalizadas[t.id] ?? 0;
    const emLinhas = temRestante ? Math.max(0, t.quantidade - permuta - pers) : explicitas[t.id] ?? 0;
    return { id: t.id, permuta, personalizadas: pers, emLinhas, sobra: t.quantidade - permuta - pers - emLinhas };
  });
}

export function ProdutoEtapa({ e, set, r, ir }: Props) {
  const etapa = ETAPAS.find((x) => x.id === 'mix')!;
  const m = r?.mix;
  const vgvBruto = e.mix.reduce((a, t) => a + t.quantidade * t.areaPrivativa * t.precoM2, 0);
  const areaTotal = e.mix.reduce((a, t) => a + t.quantidade * t.areaPrivativa, 0);
  const unidades = e.mix.reduce((a, t) => a + t.quantidade, 0);
  const destino = destinoDasUnidades(e, r);
  const difArea = e.obra.areaPrivativa - areaTotal;
  const areaConfere = areaTotal > 0 && Math.abs(difArea) <= 0.005 * areaTotal;

  const mudar = (i: number, f: (t: Tipologia) => void) => set((d) => void f(d.mix[i]));
  const mover = (i: number, para: number) =>
    set((d) => {
      const [t] = d.mix.splice(i, 1);
      d.mix.splice(para, 0, t);
    });

  // Grupos por família do nome ("Apto 2D - Final 01" → "Apto 2D"), na ordem em que aparecem.
  const grupos: { nome: string; itens: number[] }[] = [];
  e.mix.forEach((t, i) => {
    const g = familia(t.nome);
    const achado = grupos.find((x) => x.nome === g);
    if (achado) achado.itens.push(i);
    else grupos.push({ nome: g, itens: [i] });
  });
  const mostrarGrupos = grupos.length > 1 && grupos.length < e.mix.length;
  const maiorVgv = Math.max(1, ...grupos.map((g) => g.itens.reduce((a, i) => a + e.mix[i].quantidade * e.mix[i].areaPrivativa * e.mix[i].precoM2, 0)));

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="mix" />
      <ComoFunciona>
        <p>
          Cada <b>tipologia</b> é um tipo de unidade com a mesma área e o mesmo preço por m² (ex.: “Apto 2 dormitórios – final 01”). O valor de tabela de uma
          unidade é <b>área privativa × preço por m²</b>, e o <b>VGV bruto</b> é a soma de todas as unidades a preço de tabela.
        </p>
        <p>
          Se parte do terreno é paga em unidades ou em área construída (<b>permuta física</b>, definida na página Terreno), essas unidades não são vendidas: o{' '}
          <b>VGV líquido</b> é o que sobra para vender. As unidades desta página são distribuídas nas linhas de venda da página Vendas, e a área privativa total
          precisa bater com a área privativa informada na página Obra.
        </p>
        <p>
          Você pode digitar o <b>ticket</b> ou o <b>VGV</b> de uma tipologia em vez do preço por m²: o sistema recalcula o preço por m² que leva a esse valor.
        </p>
      </ComoFunciona>

      <Bloco
        n={1}
        titulo="Tipologias"
        subtitulo="Preencha unidades, área e preço por m². Ticket e VGV são calculados, mas também podem ser digitados."
        acoes={
          <button
            className="botao leve"
            onClick={() => set((d) => void d.mix.push({ id: novoId('tip'), nome: 'Nova tipologia', quantidade: 1, areaPrivativa: 0, precoM2: m?.precoMedioM2 ?? 0 }))}
          >
            + tipologia
          </button>
        }
      >
        <div className="rolagem-x">
          <table className="tabela-v2 tabela-mix">
            <thead>
              <tr>
                <th />
                <th>Tipologia</th>
                <th className="dir">Unidades</th>
                <th className="dir">Área privativa (m²)</th>
                <th className="dir">Preço (R$/m²)</th>
                <th className="dir">Ticket (R$)</th>
                <th className="dir">VGV (R$)</th>
                <th className="dir">% do VGV</th>
                <th className="dir" title="Unidades entregues ao dono do terreno (permuta física)">
                  Permuta
                </th>
                <th className="dir">À venda</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <GrupoMix
                  key={g.nome}
                  nome={mostrarGrupos && g.itens.length > 1 ? g.nome : null}
                  itens={g.itens}
                  e={e}
                  vgvBruto={vgvBruto}
                  destino={destino}
                  mudar={mudar}
                  mover={mover}
                  clonar={(i) =>
                    set((d) => {
                      const t = d.mix[i];
                      d.mix.splice(i + 1, 0, { ...t, id: novoId('tip'), nome: `${t.nome} (cópia)` });
                    })
                  }
                  remover={(i) =>
                    void confirmar(`Remover a tipologia "${e.mix[i].nome}"?`, {
                      confirmar: 'Remover',
                      perigo: true,
                      texto: 'Linhas de venda que usam esta tipologia vão acusar pendência. Dá para desfazer com Ctrl+Z.',
                    }).then((ok) => ok && set((d) => void d.mix.splice(i, 1)))
                  }
                />
              ))}
              {!e.mix.length && (
                <tr>
                  <td colSpan={11} className="cinza">
                    Nenhuma tipologia. Use “+ tipologia”.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td>
                  <b>Total</b>
                </td>
                <td className="dir">
                  <b>{inteiro(unidades)}</b>
                </td>
                <td className="dir">
                  <b>{decimal(areaTotal)}</b>
                </td>
                <td className="dir" title="VGV bruto ÷ área privativa total">
                  <b>{areaTotal ? moeda(vgvBruto / areaTotal) : '—'}</b>
                  <div className="como">médio</div>
                </td>
                <td className="dir">
                  <b>{unidades ? moeda(vgvBruto / unidades) : '—'}</b>
                  <div className="como">médio</div>
                </td>
                <td className="dir">
                  <b>{moeda(vgvBruto)}</b>
                </td>
                <td className="dir">100%</td>
                <td className="dir">{inteiro(destino.reduce((a, x) => a + x.permuta, 0))}</td>
                <td className="dir">{inteiro(unidades - destino.reduce((a, x) => a + x.permuta, 0))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Bloco>

      <Bloco n={2} titulo="Do VGV bruto ao VGV líquido" subtitulo="Quanto do produto fica para vender depois de pagar o terreno em unidades ou área.">
        {m ? (
          <div className="equacao">
            <div>
              <small>VGV bruto</small>
              <b>{moeda(m.vgvBruto)}</b>
              <span>{inteiro(m.unidades)} unidades a preço de tabela</span>
            </div>
            <i>−</i>
            <div>
              <small>Permuta por unidades</small>
              <b>{moeda(m.permutaPorUnidades)}</b>
              <span>unidades específicas entregues</span>
            </div>
            <i>−</i>
            <div>
              <small>Permuta por valor ou área</small>
              <b>{moeda(m.permutaPorValor)}</b>
              <span>rateada entre as linhas de venda</span>
            </div>
            <i>=</i>
            <div className="resultado">
              <small>VGV líquido</small>
              <b>{moeda(m.vgvLiquido)}</b>
              <span>{m.vgvBruto ? pct(m.vgvLiquido / m.vgvBruto, 1) : '—'} do bruto fica para vender</span>
            </div>
          </div>
        ) : (
          <p className="cinza">O estudo precisa ser calculado para mostrar o VGV líquido.</p>
        )}
        <p className="nota">
          A permuta é definida na página{' '}
          <button className="link-v2" onClick={() => ir('terreno')}>
            Terreno
          </button>
          . Descontos comerciais e vendas personalizadas ficam na página{' '}
          <button className="link-v2" onClick={() => ir('vendas')}>
            Vendas
          </button>{' '}
          e reduzem a receita, não o VGV.
        </p>
      </Bloco>

      {grupos.length > 1 && (
        <Bloco n={3} titulo="Peso de cada produto" subtitulo="Participação no número de unidades e no VGV bruto, por tipo de produto.">
          <table className="tabela-v2 tabela-peso">
            <thead>
              <tr>
                <th>Produto</th>
                <th className="dir">Unidades</th>
                <th className="dir">% unidades</th>
                <th className="dir">Área (m²)</th>
                <th className="dir">R$/m² médio</th>
                <th className="dir">VGV</th>
                <th className="dir">% VGV</th>
                <th style={{ width: '28%' }} />
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => {
                const q = g.itens.reduce((a, i) => a + e.mix[i].quantidade, 0);
                const ar = g.itens.reduce((a, i) => a + e.mix[i].quantidade * e.mix[i].areaPrivativa, 0);
                const v = g.itens.reduce((a, i) => a + e.mix[i].quantidade * e.mix[i].areaPrivativa * e.mix[i].precoM2, 0);
                return (
                  <tr key={g.nome}>
                    <td>
                      <b>{g.nome}</b>
                    </td>
                    <td className="dir">{inteiro(q)}</td>
                    <td className="dir">{unidades ? pct(q / unidades, 1) : '—'}</td>
                    <td className="dir">{decimal(ar)}</td>
                    <td className="dir">{ar ? moeda(v / ar) : '—'}</td>
                    <td className="dir">{moeda(v)}</td>
                    <td className="dir">{vgvBruto ? pct(v / vgvBruto, 1) : '—'}</td>
                    <td>
                      <div className="barra-peso" title={`${pct(v / (vgvBruto || 1), 1)} do VGV`}>
                        <span style={{ width: `${(v / maiorVgv) * 100}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Bloco>
      )}

      <Bloco
        n={grupos.length > 1 ? 4 : 3}
        titulo="Tabela de vendas unidade a unidade"
        subtitulo="Preço de cada unidade com ajustes de posição, comparado com o custo que cabe a ela."
      >
        <TabelaUnidades e={e} set={set} />
      </Bloco>

      <Bloco
        n={grupos.length > 1 ? 5 : 4}
        titulo="Conferência com as outras páginas"
        subtitulo="As unidades precisam ter destino e a área precisa bater com a da obra."
      >
        {(() => {
          const problemas = destino.filter((x) => Math.abs(x.sobra) > 1e-9).length;
          return (
            <details className="detalhe-conf" open={problemas > 0}>
              <summary>
                {problemas === 0 ? (
                  <span className="criterio-status ok">✓ as {inteiro(unidades)} unidades têm destino</span>
                ) : (
                  <span className="criterio-status nao">
                    {problemas} {problemas === 1 ? 'tipologia' : 'tipologias'} com unidades sem destino ou a mais
                  </span>
                )}{' '}
                <span className="cinza">ver por tipologia (permuta, vendas personalizadas e linhas de venda)</span>
              </summary>
        <table className="tabela-v2">
            <thead>
              <tr>
                <th>Tipologia</th>
                <th className="dir">No produto</th>
                <th className="dir">Permuta</th>
                <th className="dir">Vendas personalizadas</th>
                <th className="dir">Linhas de venda</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {e.mix.map((t, i) => {
                const x = destino[i];
                return (
                  <tr key={t.id}>
                    <td>{t.nome}</td>
                    <td className="dir">{inteiro(t.quantidade)}</td>
                    <td className="dir">{x.permuta ? inteiro(x.permuta) : '—'}</td>
                    <td className="dir">{x.personalizadas ? inteiro(x.personalizadas) : '—'}</td>
                    <td className="dir">{inteiro(x.emLinhas)}</td>
                    <td>
                      {Math.abs(x.sobra) < 1e-9 ? (
                        <span className="criterio-status ok">✓ todas com destino</span>
                      ) : x.sobra > 0 ? (
                        <span className="criterio-status nao">{inteiro(x.sobra)} sem linha de venda</span>
                      ) : (
                        <span className="criterio-status nao">{inteiro(-x.sobra)} a mais que o produto</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
            </details>
          );
        })()}
        <div className="linha-conf">
          <span>
            Área privativa: produto <b>{decimal(areaTotal)} m²</b> · obra <b>{decimal(e.obra.areaPrivativa)} m²</b>
          </span>
          {areaConfere ? (
            <span className="criterio-status ok">✓ conferem</span>
          ) : (
            <>
              <span className="criterio-status nao">diferença de {decimal(Math.abs(difArea))} m²</span>
              <button className="link-v2" onClick={() => set((d) => void (d.obra.areaPrivativa = Math.round(areaTotal * 100) / 100))}>
                usar a área do produto na obra
              </button>
            </>
          )}
        </div>
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Unidades', valor: inteiro(unidades), nota: `${grupos.length} ${grupos.length === 1 ? 'produto' : 'produtos'}, ${e.mix.length} tipologias` },
          { rotulo: 'Área privativa', valor: `${decimal(areaTotal)} m²`, nota: areaConfere ? 'confere com a obra' : 'difere da obra', estado: areaConfere ? 'ok' : 'alerta' },
          { rotulo: 'Preço médio', valor: areaTotal ? `${moeda(vgvBruto / areaTotal)}/m²` : '—', nota: unidades ? `ticket médio ${moeda(vgvBruto / unidades)}` : '' },
          { rotulo: 'VGV bruto', valor: moeda(vgvBruto) },
          {
            rotulo: 'VGV líquido',
            valor: m ? moeda(m.vgvLiquido) : '—',
            nota: m && m.vgvPermuta ? `após ${moeda(m.vgvPermuta)} de permuta` : 'sem permuta física',
            estado: destino.every((x) => Math.abs(x.sobra) < 1e-9) ? 'ok' : 'alerta',
          },
        ]}
      />
    </>
  );
}

function GrupoMix(p: {
  nome: string | null;
  itens: number[];
  e: Estudo;
  vgvBruto: number;
  destino: ReturnType<typeof destinoDasUnidades>;
  mudar: (i: number, f: (t: Tipologia) => void) => void;
  mover: (i: number, para: number) => void;
  clonar: (i: number) => void;
  remover: (i: number) => void;
}) {
  const { e } = p;
  const vgvGrupo = p.itens.reduce((a, i) => a + e.mix[i].quantidade * e.mix[i].areaPrivativa * e.mix[i].precoM2, 0);
  const qGrupo = p.itens.reduce((a, i) => a + e.mix[i].quantidade, 0);
  return (
    <>
      {p.nome && (
        <tr className="grupo-linha">
          <td />
          <td colSpan={1}>
            <b>{p.nome}</b>
          </td>
          <td className="dir">{inteiro(qGrupo)}</td>
          <td colSpan={3} />
          <td className="dir">{moeda(vgvGrupo)}</td>
          <td className="dir">{p.vgvBruto ? pct(vgvGrupo / p.vgvBruto, 1) : ''}</td>
          <td colSpan={3} />
        </tr>
      )}
      {p.itens.map((i) => {
        const t = e.mix[i];
        const ticket = t.areaPrivativa * t.precoM2;
        const vgv = t.quantidade * ticket;
        const x = p.destino[i];
        return (
          <tr key={t.id}>
            <td className="ordem">
              <button className="x" title="Subir" disabled={i === 0} onClick={() => p.mover(i, i - 1)}>
                ↑
              </button>
              <button className="x" title="Descer" disabled={i === e.mix.length - 1} onClick={() => p.mover(i, i + 1)}>
                ↓
              </button>
            </td>
            <td>
              <input className="nome-tip" title={t.nome} value={t.nome} onChange={(ev) => p.mudar(i, (z) => void (z.nome = ev.target.value))} />
            </td>
            <td className="dir">
              <NumInput valor={t.quantidade} largura={50} casas={0} onChange={(v) => p.mudar(i, (z) => void (z.quantidade = Math.max(0, Math.round(v ?? 0))))} />
            </td>
            <td className="dir">
              <NumInput valor={t.areaPrivativa} largura={70} casas={2} onChange={(v) => p.mudar(i, (z) => void (z.areaPrivativa = v ?? 0))} />
            </td>
            <td className="dir">
              <NumInput valor={t.precoM2} agrupar largura={84} casas={2} onChange={(v) => p.mudar(i, (z) => void (z.precoM2 = v ?? 0))} />
            </td>
            <td className="dir calc-editavel" title="Digite um ticket para recalcular o preço por m²">
              <NumInput
                valor={Math.round(ticket * 100) / 100}
                agrupar
                largura={104}
                casas={2}
                onChange={(v) => t.areaPrivativa > 0 && v !== undefined && p.mudar(i, (z) => void (z.precoM2 = v / z.areaPrivativa))}
              />
            </td>
            <td className="dir calc-editavel" title="Digite um VGV para recalcular o preço por m²">
              <NumInput
                valor={Math.round(vgv * 100) / 100}
                agrupar
                largura={112}
                casas={2}
                onChange={(v) =>
                  t.areaPrivativa > 0 && t.quantidade > 0 && v !== undefined && p.mudar(i, (z) => void (z.precoM2 = v / (z.quantidade * z.areaPrivativa)))
                }
              />
            </td>
            <td className="dir cinza">{p.vgvBruto ? pct(vgv / p.vgvBruto, 1) : ''}</td>
            <td className="dir">{x.permuta ? inteiro(x.permuta) : '—'}</td>
            <td className="dir">{inteiro(t.quantidade - x.permuta)}</td>
            <td className="acoes">
              <button className="x" title="Duplicar tipologia" onClick={() => p.clonar(i)}>
                ⧉
              </button>
              <button className="x" title="Remover" onClick={() => p.remover(i)}>
                ×
              </button>
            </td>
          </tr>
        );
      })}
    </>
  );
}
