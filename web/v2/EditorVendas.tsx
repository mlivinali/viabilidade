import { Fragment, useState } from 'react';
import type { Estudo, LinhaVenda, MapaMensal, PlanoPagamento, Velocidade } from '../../src/motor/tipos';
import type { ResultadoLinha } from '../../src/motor/vendas';
import { inteiro, moeda, pct } from '../formato';
import { NumInput } from '../ui';
import { CampoV2, GradeCampos, rotuloMesLongo, Segmentado } from './moldura';
import { TabelaMeses } from './TabelaMeses';

type Lista = Exclude<LinhaVenda['unidades'], 'RESTANTE'>;

/** Editor de uma linha de venda: unidades, desconto, plano de pagamento e velocidade, cada um num quadro. */
export function EditorLinhaV2(p: {
  l: LinhaVenda;
  setL: (l: LinhaVenda) => void;
  rl: ResultadoLinha | undefined;
  e: Estudo;
  mesFimObra: number;
}) {
  const { l, setL, rl, e } = p;
  const planos = e.catalogos?.planos ?? {};
  const velocidades = e.catalogos?.velocidades ?? {};
  const plano = typeof l.plano === 'string' ? planos[l.plano] : l.plano;
  const vel = typeof l.velocidade === 'string' ? velocidades[l.velocidade] : l.velocidade;
  const lista = l.unidades === 'RESTANTE' ? null : (l.unidades as Lista);
  const base = rl?.vgvAVenda;

  return (
    <div className="editor-linha">
      <section className="quadro">
        <h4>1 · Unidades e desconto</h4>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Nome da linha" largo>
            <input value={l.nome} onChange={(ev) => setL({ ...l, nome: ev.target.value })} />
          </CampoV2>
          <CampoV2 rotulo="Desconto sobre a tabela" dica="%" calculado={rl ? `= ${moeda(rl.desconto)}` : ''}>
            <NumInput valor={l.desconto} escala={100} onChange={(v) => setL({ ...l, desconto: v ?? 0 })} />
          </CampoV2>
          <CampoV2 rotulo="Quais unidades">
            <Segmentado
              valor={lista ? 'LISTA' : 'RESTANTE'}
              opcoes={[
                ['LISTA', 'Escolhidas'],
                ['RESTANTE', 'Todas as restantes'],
              ]}
              onChange={(t) => setL({ ...l, unidades: t === 'RESTANTE' ? 'RESTANTE' : [] })}
            />
          </CampoV2>
        </GradeCampos>
        {lista && (
          <table className="tabela-v2 compacta" style={{ maxWidth: 700 }}>
            <thead>
              <tr>
                <th>Tipologia</th>
                <th className="dir">No produto</th>
                <th className="dir">Nesta linha</th>
                <th className="dir">Preço de tabela</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lista.map((u) => {
                const tp = e.mix.find((t) => t.id === u.tipologiaId);
                return (
                  <tr key={u.tipologiaId}>
                    <td>{tp ? tp.nome : <span className="alerta">tipologia removida do produto</span>}</td>
                    <td className="dir">{tp ? inteiro(tp.quantidade) : '—'}</td>
                    <td className="dir">
                      <NumInput
                        valor={u.quantidade}
                        casas={0}
                        largura={56}
                        onChange={(n) => setL({ ...l, unidades: lista.map((x) => (x.tipologiaId === u.tipologiaId ? { ...x, quantidade: Math.max(0, Math.round(n ?? 0)) } : x)) })}
                      />
                    </td>
                    <td className="dir cinza">{tp ? moeda(u.quantidade * tp.areaPrivativa * tp.precoM2) : ''}</td>
                    <td>
                      <button className="x" title="Tirar da linha" onClick={() => setL({ ...l, unidades: lista.filter((x) => x.tipologiaId !== u.tipologiaId) })}>
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {lista && (
          <select
            value=""
            onChange={(ev) => ev.target.value && setL({ ...l, unidades: [...lista, { tipologiaId: ev.target.value, quantidade: 1 }] })}
          >
            <option value="">+ incluir tipologia…</option>
            {e.mix
              .filter((t) => !lista.some((u) => u.tipologiaId === t.id))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
          </select>
        )}
        {rl && (
          <p className="nota">
            Tabela {moeda(rl.vgvTabela)} − permuta rateada {moeda(rl.permutaRateada)} − desconto {moeda(rl.desconto)} = <b>à venda {moeda(rl.vgvAVenda)}</b>
          </p>
        )}
      </section>

      <section className="quadro">
        <h4>2 · Plano de pagamento</h4>
        <EscolhaCatalogo
          rotulo="plano"
          valor={l.plano}
          nomes={Object.keys(planos)}
          onChange={(v) => setL({ ...l, plano: v === null ? structuredClone(plano!) : v })}
        />
        {plano && (
          <EditorPlanoV2
            p={plano}
            base={base}
            mesBase={e.mesBase}
            mesFimObra={p.mesFimObra}
            mesRepasse={rl?.mesRepasse}
            somenteLeitura={typeof l.plano === 'string'}
            onChange={(np) => setL({ ...l, plano: np })}
          />
        )}
      </section>

      <section className="quadro">
        <h4>3 · Velocidade de vendas</h4>
        <EscolhaCatalogo
          rotulo="velocidade"
          valor={l.velocidade}
          nomes={Object.keys(velocidades)}
          onChange={(v) => setL({ ...l, velocidade: v === null ? structuredClone(vel!) : v })}
        />
        {vel && (
          <EditorVelocidadeV2 v={vel} base={base} mesBase={e.mesBase} somenteLeitura={typeof l.velocidade === 'string'} onChange={(nv) => setL({ ...l, velocidade: nv })} />
        )}
        {rl && Math.abs(rl.fracaoVendida - 1) > 1e-4 && (
          <p className="alerta-v2">
            A velocidade vende {pct(rl.fracaoVendida, 1)} da linha. {rl.fracaoVendida < 1 ? 'O que faltar fica em estoque e não entra no caixa.' : 'Passa de 100%.'}
          </p>
        )}
      </section>
    </div>
  );
}

/** Usa um plano/velocidade do catálogo ou um próprio da linha. */
function EscolhaCatalogo<T>(p: { rotulo: string; valor: T | string; nomes: string[]; onChange: (v: string | null) => void }) {
  const doCatalogo = typeof p.valor === 'string';
  if (!p.nomes.length && !doCatalogo) return null;
  return (
    <div className="escolha-catalogo">
      <select value={doCatalogo ? (p.valor as string) : ''} onChange={(ev) => p.onChange(ev.target.value || null)}>
        <option value="">{p.rotulo === 'plano' ? 'Plano próprio desta linha' : 'Velocidade própria desta linha'}</option>
        {p.nomes.map((k) => (
          <option key={k} value={k}>
            Salvo: {k}
          </option>
        ))}
      </select>
      {doCatalogo && (
        <span className="cinza">
          Usando o {p.rotulo} salvo “{p.valor as string}”: muda em todas as linhas que o usam. Para editar só nesta linha,{' '}
          <button className="link-v2" onClick={() => p.onChange(null)}>
            fazer uma cópia própria
          </button>
          .
        </span>
      )}
    </div>
  );
}

type Comp = 'mensais' | 'trimestrais' | 'semestrais' | 'anuais';
const COMPS: [string, Comp, 'mensaisPct' | 'trimestraisPct' | 'semestraisPct' | 'anuaisPct', number][] = [
  ['Mensais', 'mensais', 'mensaisPct', 1],
  ['Trimestrais', 'trimestrais', 'trimestraisPct', 3],
  ['Semestrais', 'semestrais', 'semestraisPct', 6],
  ['Anuais', 'anuais', 'anuaisPct', 12],
];

export function EditorPlanoV2(p: {
  p: PlanoPagamento;
  onChange: (p: PlanoPagamento) => void;
  base?: number;
  mesBase: string;
  mesFimObra: number;
  mesRepasse?: number;
  somenteLeitura?: boolean;
}) {
  const pl = p.p;
  const ch = (np: PlanoPagamento) => !p.somenteLeitura && p.onChange(np);
  const baloes = pl.baloes ?? [];
  const alocado = pl.sinalPct + pl.mensaisPct + (pl.trimestraisPct ?? 0) + pl.semestraisPct + pl.anuaisPct + baloes.reduce((a, b) => a + b.pct, 0);
  const repasse = 1 - alocado;
  const emR = (f: number) => (p.base ? <span className="cinza">{moeda(f * p.base)}</span> : null);
  const baloesMapa: MapaMensal = Object.fromEntries(baloes.map((b) => [b.mes, b.pct]));
  return (
    <fieldset className="plano-v2" disabled={p.somenteLeitura}>
      <table className="tabela-v2 compacta" style={{ maxWidth: 900 }}>
        <thead>
          <tr>
            <th>Parte</th>
            <th className="dir">% do valor</th>
            {p.base !== undefined && <th className="dir">Na linha</th>}
            <th>Quantas parcelas</th>
            <th>Quando</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Entrada (sinal)</td>
            <td className="dir">
              <NumInput valor={pl.sinalPct} escala={100} largura={70} onChange={(v) => ch({ ...pl, sinalPct: v ?? 0 })} />
            </td>
            {p.base !== undefined && <td className="dir">{emR(pl.sinalPct)}</td>}
            <td className="cinza">1</td>
            <td className="cinza">no mês da venda</td>
          </tr>
          {COMPS.map(([nome, k, kPct, periodo]) => {
            const v = pl[kPct] ?? 0;
            const n = pl.nParcelas?.[k];
            return (
              <tr key={k}>
                <td>{nome}</td>
                <td className="dir">
                  <NumInput valor={v} escala={100} largura={70} onChange={(x) => ch({ ...pl, [kPct]: x ?? 0 })} />
                </td>
                {p.base !== undefined && <td className="dir">{emR(v)}</td>}
                <td>
                  <NumInput
                    valor={n}
                    casas={0}
                    largura={56}
                    vazioPermitido
                    onChange={(x) => ch({ ...pl, nParcelas: { ...pl.nParcelas, [k]: x === undefined ? undefined : Math.max(1, Math.round(x)) } })}
                  />{' '}
                  {n === undefined && v > 0 && <span className="cinza">até a entrega</span>}
                </td>
                <td className="cinza">
                  {v > 0
                    ? `${periodo === 1 ? 'todo mês' : `a cada ${periodo} meses`}, a partir da venda${pl.carenciaMeses ? ` + ${pl.carenciaMeses} de carência` : ''}`
                    : ''}
                </td>
              </tr>
            );
          })}
          <tr>
            <td>Balões</td>
            <td className="dir">{pct(baloes.reduce((a, b) => a + b.pct, 0), 2)}</td>
            {p.base !== undefined && <td className="dir">{emR(baloes.reduce((a, b) => a + b.pct, 0))}</td>}
            <td className="cinza">{baloes.length}</td>
            <td className="cinza">em meses fixos (abaixo)</td>
          </tr>
          <tr className="destaque-linha">
            <td>
              <b>Repasse (o que sobra)</b>
            </td>
            <td className={`dir ${repasse < -1e-9 ? 'alerta' : ''}`}>
              <b>{pct(repasse, 2)}</b>
            </td>
            {p.base !== undefined && <td className="dir">{emR(Math.max(0, repasse))}</td>}
            <td>
              <NumInput valor={pl.repasseParcelas ?? 1} casas={0} largura={56} onChange={(v) => ch({ ...pl, repasseParcelas: Math.max(1, Math.round(v ?? 1)) })} />
            </td>
            <td className="cinza">
              {pl.repasseMesesAposObra} {pl.repasseMesesAposObra === 1 ? 'mês' : 'meses'} após a entrega
              {p.mesRepasse ? ` (${rotuloMesLongo(p.mesBase, p.mesRepasse)})` : ''}
            </td>
          </tr>
        </tbody>
      </table>
      {repasse < -1e-9 && <p className="alerta-v2">As partes somam mais de 100%: reduza alguma delas.</p>}

      <GradeCampos colunas={4}>
        <CampoV2 rotulo="Repasse" dica="meses após a entrega" ajuda="Tempo entre a entrega das chaves e o pagamento do saldo (em geral, financiamento bancário do comprador).">
          <NumInput valor={pl.repasseMesesAposObra} casas={0} onChange={(v) => ch({ ...pl, repasseMesesAposObra: Math.max(0, Math.round(v ?? 0)) })} />
        </CampoV2>
        <CampoV2 rotulo="Carência" dica="meses" ajuda="Meses entre a entrada e a primeira parcela.">
          <NumInput valor={pl.carenciaMeses ?? 0} casas={0} onChange={(v) => ch({ ...pl, carenciaMeses: v ? Math.round(v) : undefined })} />
        </CampoV2>
        <CampoV2 rotulo="Parcelas depois da entrega" ajuda="Para partes com número fixo de parcelas: o que cair depois da entrega pode seguir normalmente ou ir para o repasse.">
          <select value={pl.limite ?? 'LIVRE'} onChange={(ev) => ch({ ...pl, limite: ev.target.value as 'LIVRE' | 'FIM_OBRA' })}>
            <option value="LIVRE">seguem normalmente</option>
            <option value="FIM_OBRA">vão para o repasse</option>
          </select>
        </CampoV2>
        <CampoV2 rotulo="Intermediárias contadas" ajuda="Como contar as parcelas trimestrais, semestrais e anuais sem número fixo. A regra antiga existe só para reproduzir a planilha original.">
          <select value={pl.contagemIntermediarias} onChange={(ev) => ch({ ...pl, contagemIntermediarias: ev.target.value as PlanoPagamento['contagemIntermediarias'] })}>
            <option value="PRAZO_RESTANTE">pelo prazo até a entrega</option>
            <option value="LEGADO_PLANILHA">regra antiga da planilha</option>
          </select>
        </CampoV2>
        <CampoV2 rotulo="Comissão deste plano" dica="% da venda" ajuda="Opcional. Comissão de corretagem das vendas feitas neste plano. Em branco, vale a comissão da página Despesas.">
          <NumInput
            valor={pl.comissao?.pct}
            escala={100}
            vazioPermitido
            onChange={(v) => ch({ ...pl, comissao: v ? { pct: v, forma: pl.comissao?.forma ?? 'VENDA' } : undefined })}
          />
        </CampoV2>
        {pl.comissao && (
          <CampoV2 rotulo="Comissão paga">
            <select value={pl.comissao.forma} onChange={(ev) => ch({ ...pl, comissao: { ...pl.comissao!, forma: ev.target.value as 'VENDA' | 'RECEBIMENTO' } })}>
              <option value="VENDA">no mês da venda</option>
              <option value="RECEBIMENTO">conforme o recebimento</option>
            </select>
          </CampoV2>
        )}
      </GradeCampos>

      <details className="detalhe-conf" open={baloes.length > 0}>
        <summary>
          <span>Balões em meses fixos</span> <span className="cinza">{baloes.length ? `${baloes.length} balão(ões)` : 'nenhum'} · balão antes da venda vai para o repasse</span>
        </summary>
        <TabelaMeses
          valor={baloesMapa}
          percentual
          base={p.base}
          rotulo="% do valor"
          semMeta
          mesBase={p.mesBase}
          onChange={(m) => ch({ ...pl, baloes: Object.entries(m).map(([mes, v]) => ({ mes: Number(mes), pct: v })) })}
        />
      </details>
    </fieldset>
  );
}

/** Velocidade: gerador rápido (lançamento + ritmo) e a tabela mês a mês de vendas e distratos. */
export function EditorVelocidadeV2(p: { v: Velocidade; onChange: (v: Velocidade) => void; base?: number; mesBase: string; somenteLeitura?: boolean }) {
  const [ini, setIni] = useState<number | undefined>(() => {
    const ks = Object.keys(p.v.vendasPct).map(Number);
    return ks.length ? Math.min(...ks) : 1;
  });
  const [meses, setMeses] = useState<number | undefined>(() => Object.keys(p.v.vendasPct).length || 12);
  const [lanc, setLanc] = useState<number | undefined>(0.2);
  const ch = (nv: Velocidade) => !p.somenteLeitura && p.onChange(nv);
  const gerar = () => {
    if (!ini || !meses) return;
    const o: MapaMensal = {};
    const l = Math.min(1, Math.max(0, lanc ?? 0));
    if (meses === 1) o[ini] = 1;
    else {
      o[ini] = l;
      for (let k = 1; k < meses; k++) o[ini + k] = (1 - l) / (meses - 1);
    }
    ch({ ...p.v, vendasPct: o });
  };
  return (
    <fieldset className="plano-v2" disabled={p.somenteLeitura}>
      <div className="gerador">
        <b>Gerar rapidamente:</b> vender a partir do mês
        <NumInput valor={ini} casas={0} largura={48} onChange={setIni} vazioPermitido />
        {ini ? <span className="cinza">({rotuloMesLongo(p.mesBase, ini)})</span> : null}
        em
        <NumInput valor={meses} casas={0} largura={44} onChange={setMeses} vazioPermitido />
        meses, com
        <NumInput valor={lanc} escala={100} largura={52} onChange={setLanc} vazioPermitido />% no primeiro mês e o resto igual nos demais
        <button className="botao leve" disabled={!ini || !meses} onClick={gerar}>
          gerar
        </button>
      </div>
      <div className="duas-v2">
        <div>
          <div className="subtitulo-grade">Vendas (% das unidades da linha)</div>
          <TabelaMeses valor={p.v.vendasPct} percentual base={p.base} mesBase={p.mesBase} onChange={(m) => ch({ ...p.v, vendasPct: m })} />
        </div>
        <div>
          <div className="subtitulo-grade">Distratos (% das unidades da linha)</div>
          <TabelaMeses valor={p.v.distratosPct} percentual semMeta base={p.base} mesBase={p.mesBase} onChange={(m) => ch({ ...p.v, distratosPct: m })} />
        </div>
      </div>
    </fieldset>
  );
}

/** Planos e velocidades salvos (reutilizáveis entre linhas), vendas personalizadas e riscos da venda. */
export function VendasExtrasV2({ e, set, mesFimObra, planoEmPalavras }: { e: Estudo; set: (f: (d: Estudo) => void) => void; mesFimObra: number; planoEmPalavras: (p: PlanoPagamento) => string }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const planos = e.catalogos?.planos ?? {};
  const velocidades = e.catalogos?.velocidades ?? {};
  const usos = (k: string, campo: 'plano' | 'velocidade') => e.vendas.linhas.filter((l) => l[campo] === k).length;
  const renomear = (campo: 'planos' | 'velocidades', de: string, para: string) =>
    set((d) => {
      const cat = (d.catalogos ??= {})[campo]!;
      if (!para || cat[para]) return;
      cat[para] = cat[de] as never;
      delete cat[de];
      for (const l of d.vendas.linhas) {
        if (campo === 'planos' && l.plano === de) l.plano = para;
        if (campo === 'velocidades' && l.velocidade === de) l.velocidade = para;
      }
    });
  const remover = (campo: 'planos' | 'velocidades', k: string) =>
    set((d) => {
      const cat = d.catalogos![campo]!;
      const copia = structuredClone(cat[k]);
      delete cat[k];
      // Linhas que usavam o item salvo ficam com uma cópia própria: nada muda no cálculo.
      for (const l of d.vendas.linhas) {
        if (campo === 'planos' && l.plano === k) l.plano = structuredClone(copia) as PlanoPagamento;
        if (campo === 'velocidades' && l.velocidade === k) l.velocidade = structuredClone(copia) as Velocidade;
      }
    });
  const dist = e.vendas.distrato;
  const inad = e.vendas.inadimplencia;
  return (
    <div className="extras-v2">
      <section className="quadro">
        <h4>Planos de pagamento salvos</h4>
        <p className="nota">Um plano salvo pode ser usado por várias linhas; mudar o plano muda todas elas. Para salvar o plano de uma linha, abra a linha e use “salvar este plano”.</p>
        <table className="tabela-v2 compacta" style={{ maxWidth: 980 }}>
          <tbody>
            {Object.entries(planos).map(([k, pl]) => (
              <Fragment key={k}>
                <tr>
                  <td>
                    <input defaultValue={k} onBlur={(ev) => ev.target.value !== k && renomear('planos', k, ev.target.value.trim())} />
                  </td>
                  <td className="cinza">{planoEmPalavras(pl)}</td>
                  <td className="cinza">{usos(k, 'plano')} linha(s)</td>
                  <td className="acoes">
                    <button className="link-v2" onClick={() => setAberto(aberto === `p:${k}` ? null : `p:${k}`)}>
                      {aberto === `p:${k}` ? 'fechar' : 'editar'}
                    </button>{' '}
                    <button className="x" title="Remover (as linhas que usam ficam com uma cópia própria)" onClick={() => remover('planos', k)}>
                      ×
                    </button>
                  </td>
                </tr>
                {aberto === `p:${k}` && (
                  <tr>
                    <td colSpan={4}>
                      <EditorPlanoV2 p={pl} mesBase={e.mesBase} mesFimObra={mesFimObra} onChange={(np) => set((d) => void (d.catalogos!.planos![k] = np))} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!Object.keys(planos).length && (
              <tr>
                <td className="cinza">Nenhum plano salvo.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="quadro">
        <h4>Velocidades salvas</h4>
        <table className="tabela-v2 compacta" style={{ maxWidth: 980 }}>
          <tbody>
            {Object.entries(velocidades).map(([k, v]) => (
              <Fragment key={k}>
                <tr>
                  <td>
                    <input defaultValue={k} onBlur={(ev) => ev.target.value !== k && renomear('velocidades', k, ev.target.value.trim())} />
                  </td>
                  <td className="cinza">
                    {Object.keys(v.vendasPct).length} meses de venda
                    {Object.keys(v.vendasPct).length
                      ? `, de ${rotuloMesLongo(e.mesBase, Math.min(...Object.keys(v.vendasPct).map(Number)))} a ${rotuloMesLongo(e.mesBase, Math.max(...Object.keys(v.vendasPct).map(Number)))}`
                      : ''}
                  </td>
                  <td className="cinza">{usos(k, 'velocidade')} linha(s)</td>
                  <td className="acoes">
                    <button className="link-v2" onClick={() => setAberto(aberto === `v:${k}` ? null : `v:${k}`)}>
                      {aberto === `v:${k}` ? 'fechar' : 'editar'}
                    </button>{' '}
                    <button className="x" title="Remover (as linhas que usam ficam com uma cópia própria)" onClick={() => remover('velocidades', k)}>
                      ×
                    </button>
                  </td>
                </tr>
                {aberto === `v:${k}` && (
                  <tr>
                    <td colSpan={4}>
                      <EditorVelocidadeV2 v={v} mesBase={e.mesBase} onChange={(nv) => set((d) => void (d.catalogos!.velocidades![k] = nv))} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!Object.keys(velocidades).length && (
              <tr>
                <td className="cinza">Nenhuma velocidade salva.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="quadro">
        <h4>Vendas personalizadas</h4>
        <p className="nota">Unidades vendidas com desconto e recebimento próprios, fora das linhas (ex.: pré-venda a investidor).</p>
        {e.vendas.personalizadas.map((pv, k) => {
          const tp = e.mix.find((t) => t.id === pv.tipologiaId);
          const valor = tp ? pv.quantidade * tp.areaPrivativa * tp.precoM2 * (1 - pv.desconto) : 0;
          return (
            <div key={k} className="personalizada">
              <GradeCampos colunas={4}>
                <CampoV2 rotulo="Tipologia" largo>
                  <select value={pv.tipologiaId} onChange={(ev) => set((d) => void (d.vendas.personalizadas[k].tipologiaId = ev.target.value))}>
                    {e.mix.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </CampoV2>
                <CampoV2 rotulo="Unidades">
                  <NumInput valor={pv.quantidade} casas={0} onChange={(v) => set((d) => void (d.vendas.personalizadas[k].quantidade = Math.max(0, Math.round(v ?? 0))))} />
                </CampoV2>
                <CampoV2 rotulo="Desconto" dica="%" calculado={`valor da venda ${moeda(valor)}`}>
                  <NumInput valor={pv.desconto} escala={100} onChange={(v) => set((d) => void (d.vendas.personalizadas[k].desconto = v ?? 0))} />
                </CampoV2>
              </GradeCampos>
              <TabelaMeses
                valor={pv.recebimento}
                percentual
                base={valor}
                rotulo="% recebido"
                mesBase={e.mesBase}
                onChange={(m) => set((d) => void (d.vendas.personalizadas[k].recebimento = m))}
              />
              <button className="link-v2 perigo" onClick={() => set((d) => void d.vendas.personalizadas.splice(k, 1))}>
                remover esta venda
              </button>
            </div>
          );
        })}
        <button
          className="botao leve"
          onClick={() => set((d) => void d.vendas.personalizadas.push({ tipologiaId: e.mix[0]?.id ?? '', quantidade: 1, desconto: 0, recebimento: {} }))}
        >
          + venda personalizada
        </button>
      </section>

      <section className="quadro">
        <h4>Distratos, inadimplência e estoque</h4>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Como tratar o distrato" largo ajuda="Simples: o distrato só abate a venda no mês. Completo: o contrato para de pagar, a empresa retém parte do que recebeu, devolve o resto e a unidade volta à venda.">
            <Segmentado
              valor={dist?.modelo ?? 'SIMPLES'}
              opcoes={[
                ['SIMPLES', 'Simples'],
                ['COMPLETO', 'Completo (retenção e devolução)'],
              ]}
              onChange={(m) =>
                set((d) => void (d.vendas.distrato = m === 'SIMPLES' ? undefined : { modelo: 'COMPLETO', retencaoPct: 0, devolucao: 'HABITE_SE' }))
              }
            />
          </CampoV2>
          {(!dist || dist.modelo === 'SIMPLES') && (
            <CampoV2 rotulo="Custo do distrato" dica="% do valor distratado" ajuda="Multa, devolução e outros custos, como fração do valor distratado.">
              <NumInput valor={e.vendas.custoDistratoPct} escala={100} onChange={(v) => set((d) => void (d.vendas.custoDistratoPct = v ?? 0))} />
            </CampoV2>
          )}
          {dist?.modelo === 'COMPLETO' && (
            <>
              <CampoV2 rotulo="Retenção" dica="% do que foi pago" ajuda="Parte do valor pago pelo comprador que a empresa retém no distrato, conforme o contrato.">
                <NumInput valor={dist.retencaoPct} escala={100} onChange={(v) => set((d) => void (d.vendas.distrato!.retencaoPct = v ?? 0))} />
              </CampoV2>
              <CampoV2 rotulo="Devolução do restante">
                <select
                  value={dist.devolucao}
                  onChange={(ev) => set((d) => void (d.vendas.distrato!.devolucao = ev.target.value as 'HABITE_SE' | 'PRAZO'))}
                >
                  <option value="HABITE_SE">após a entrega (habite-se)</option>
                  <option value="PRAZO">um prazo depois do distrato</option>
                </select>
              </CampoV2>
              {dist.devolucao === 'PRAZO' && (
                <CampoV2 rotulo="Prazo da devolução" dica="meses">
                  <NumInput valor={dist.devolucaoMeses ?? 0} casas={0} onChange={(v) => set((d) => void (d.vendas.distrato!.devolucaoMeses = Math.max(0, Math.round(v ?? 0))))} />
                </CampoV2>
              )}
              <CampoV2 rotulo="Revenda da unidade" ajuda="Em branco: a unidade distratada fica em estoque.">
                <div className="linha-campos">
                  <NumInput
                    valor={dist.revenda?.mesesApos}
                    casas={0}
                    vazioPermitido
                    largura={50}
                    onChange={(v) =>
                      set((d) => void (d.vendas.distrato!.revenda = v === undefined ? undefined : { mesesApos: Math.round(v), descontoPct: d.vendas.distrato!.revenda?.descontoPct ?? 0 }))
                    }
                  />
                  <span>meses depois, com</span>
                  <NumInput
                    valor={dist.revenda?.descontoPct}
                    escala={100}
                    vazioPermitido
                    largura={50}
                    onChange={(v) => set((d) => void (d.vendas.distrato!.revenda && (d.vendas.distrato!.revenda.descontoPct = v ?? 0)))}
                  />
                  <span>% de desconto</span>
                </div>
              </CampoV2>
            </>
          )}
        </GradeCampos>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Parcelas pagas com atraso" dica="% das parcelas" ajuda="Não vale para entrada e repasse.">
            <NumInput
              valor={inad?.pct}
              escala={100}
              vazioPermitido
              onChange={(v) => set((d) => void (d.vendas.inadimplencia = v ? { pct: v, atrasoMeses: inad?.atrasoMeses ?? 3, perdaPct: inad?.perdaPct ?? 0 } : undefined))}
            />
          </CampoV2>
          {inad && (
            <>
              <CampoV2 rotulo="Atraso" dica="meses">
                <NumInput valor={inad.atrasoMeses} casas={0} onChange={(v) => set((d) => void (d.vendas.inadimplencia!.atrasoMeses = Math.max(0, Math.round(v ?? 0))))} />
              </CampoV2>
              <CampoV2 rotulo="Perda" dica="% do valor atrasado" ajuda="Parte do que atrasa e nunca é recebida.">
                <NumInput valor={inad.perdaPct} escala={100} onChange={(v) => set((d) => void (d.vendas.inadimplencia!.perdaPct = v ?? 0))} />
              </CampoV2>
            </>
          )}
          <CampoV2 rotulo="Custo do estoque pronto" dica="% ao mês" ajuda="Condomínio, IPTU e manutenção das unidades prontas e não vendidas, ao mês, sobre o valor delas.">
            <NumInput valor={e.vendas.estoquePosEntregaPctAm} escala={100} vazioPermitido casas={3} onChange={(v) => set((d) => void (d.vendas.estoquePosEntregaPctAm = v || undefined))} />
          </CampoV2>
        </GradeCampos>
      </section>
    </div>
  );
}
