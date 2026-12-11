import type { Resultado } from '../../src/motor/calcular';
import { soma } from '../../src/motor/vetor';
import type { Estudo, FinanciamentoProducao, Investidor } from '../../src/motor/tipos';
import { moeda, pct } from '../formato';
import { NumInput } from '../ui';
import { confirmar } from './dialogo';
import { ETAPAS, type IdEtapa } from './etapas';
import { GraficoLinhas } from './GraficoLinhas';
import { Bloco, CabecalhoEtapa, CampoV2, ComoFunciona, Conferencia, GradeCampos, RessalvasDaEtapa, rotuloMesLongo, Segmentado } from './moldura';
import { TabelaMeses } from './TabelaMeses';

type Props = { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null; ir: (id: IdEtapa) => void };

const acumulado = (v: number[]) => {
  let a = 0;
  return v.map((x) => (a += x));
};
const piorMes = (v: number[]) => {
  const ac = acumulado(v);
  const min = Math.min(0, ...ac);
  return { valor: min, mes: ac.indexOf(min) + 1 };
};
const aa = (am: number) => (1 + am) ** 12 - 1;
const am = (aaTaxa: number) => (1 + aaTaxa) ** (1 / 12) - 1;

export function CapitalEtapa({ e, set, r, ir }: Props) {
  const etapa = ETAPAS.find((x) => x.id === 'capital')!;
  const f = e.financiamento;
  const setF = (fn: (x: FinanciamentoProducao) => void) => set((d) => void (d.financiamento && fn(d.financiamento)));
  const fl = r?.fluxo;
  const rf = r?.financiamento;
  const semCapital = fl ? piorMes(fl.saldoOperacional) : null;
  const comBanco = fl ? piorMes(fl.exposicaoOperacional) : null;
  const comTudo = fl ? piorMes(fl.exposicaoTotal) : null;
  const liberado = fl ? soma(fl.financiamentoLiberado) : 0;
  const juros = fl ? -soma(fl.jurosProducao) : 0;
  const custosEmb = fl ? -soma(fl.custosEmbutidos) : 0;
  const invs = e.investidores ?? [];
  const ri = r?.investidores;
  const aportes = ri ? soma(ri.aportes) : 0;
  const data = (m: number) => `mês ${m} · ${rotuloMesLongo(e.mesBase, m)}`;
  const mesFimObra = r?.obra.mesFim ?? e.obra.mesInicio + e.obra.prazoMeses - 1;

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="capital" />
      <ComoFunciona>
        <p>
          Durante a obra, em geral o empreendimento gasta mais do que recebe. Essa falta de caixa pode ser coberta por três fontes: <b>dinheiro da própria
          empresa</b>, <b>financiamento à produção</b> (o banco libera parte do custo da obra e cobra juros sobre o saldo, que é quitado com os repasses depois
          da entrega) e <b>investidores</b> (aportam e recebem de volta com uma remuneração).
        </p>
        <p>
          O primeiro bloco mostra o tamanho do buraco de caixa e quanto cada fonte cobre. O VPL e a TIR usam o fluxo com o banco; a exposição máxima e o
          payback usam o fluxo com banco e investidores, que é o caixa que a empresa precisa ter.
        </p>
      </ComoFunciona>

      {fl && semCapital && comBanco && comTudo && (
        <Bloco n={1} titulo="Quanto de caixa o empreendimento pede" subtitulo="O pior momento do caixa acumulado, antes e depois de cada fonte de recursos.">
          <div className="equacao">
            <div>
              <small>Sem financiamento</small>
              <b>{moeda(-semCapital.valor)}</b>
              <span>pior mês: {semCapital.mes ? rotuloMesLongo(e.mesBase, semCapital.mes) : '—'}</span>
            </div>
            <i>→</i>
            <div>
              <small>Com o banco</small>
              <b>{moeda(-comBanco.valor)}</b>
              <span>{f ? `o banco cobre ${moeda(comBanco.valor - semCapital.valor)}` : 'sem financiamento'}</span>
            </div>
            <i>→</i>
            <div className="resultado">
              <small>Com banco e investidores</small>
              <b>{moeda(-comTudo.valor)}</b>
              <span>caixa próprio necessário · {comTudo.mes ? rotuloMesLongo(e.mesBase, comTudo.mes) : '—'}</span>
            </div>
          </div>
          <GraficoLinhas
            mesBase={e.mesBase}
            series={[
              { nome: 'Sem financiamento', cor: '#2F5DA8', valores: acumulado(fl.saldoOperacional), tracejada: true },
              { nome: 'Com o banco', cor: '#00A888', valores: acumulado(fl.exposicaoOperacional) },
              { nome: 'Com banco e investidores', cor: '#DA795B', valores: acumulado(fl.exposicaoTotal) },
            ]}
          />
        </Bloco>
      )}

      <Bloco n={2} titulo="Financiamento à produção" subtitulo="Crédito do banco liberado ao longo da obra e quitado com os repasses.">
        <div style={{ marginBottom: 12 }}>
          <Segmentado
            valor={!f ? 'NENHUM' : f.modo === 'EXPOSICAO' ? 'EXPOSICAO' : 'PCT_OBRA'}
            opcoes={[
              ['NENHUM', 'Sem financiamento'],
              ['PCT_OBRA', '% do custo da obra'],
              ['EXPOSICAO', 'Linha até um limite'],
            ]}
            onChange={(m) =>
              set(
                (d) =>
                  void (d.financiamento =
                    m === 'NENHUM'
                      ? undefined
                      : m === 'PCT_OBRA'
                        ? { modo: 'PCT_OBRA', pctObra: 0.5, jurosAm: d.financiamento?.jurosAm ?? 0.01 }
                        : { modo: 'EXPOSICAO', limite: 0, jurosAm: d.financiamento?.jurosAm ?? 0.01 }),
              )
            }
          />
        </div>
        {f && (
          <>
            <p className="nota">
              {f.modo === 'EXPOSICAO'
                ? 'O banco cobre a falta de caixa de cada mês, a partir do mês de início, até o saldo devedor atingir o limite.'
                : 'O banco libera, em cada mês, a fração informada do custo da obra daquele mês, respeitando as travas.'}
            </p>
            <GradeCampos colunas={4}>
              {f.modo === 'EXPOSICAO' ? (
                <>
                  <CampoV2 rotulo="Limite da linha" dica="R$" calculado={r ? `${pct(f.limite / (r.obra.custoTotal || 1), 1)} do custo da obra` : ''}>
                    <NumInput valor={f.limite} agrupar onChange={(v) => setF((x) => void (x.modo === 'EXPOSICAO' && (x.limite = v ?? 0)))} />
                  </CampoV2>
                  <CampoV2 rotulo="Pode sacar a partir do" dica="mês" calculado={data(f.mesInicio ?? e.obra.mesInicio)}>
                    <NumInput
                      valor={f.mesInicio}
                      casas={0}
                      vazioPermitido
                      onChange={(v) => setF((x) => void (x.modo === 'EXPOSICAO' && (x.mesInicio = v ? Math.round(v) : undefined)))}
                    />
                  </CampoV2>
                </>
              ) : (
                <CampoV2 rotulo="Libera" dica="% do custo da obra" calculado={r ? `até ${moeda(f.pctObra * r.obra.custoTotal)}` : ''}>
                  <NumInput valor={f.pctObra} escala={100} onChange={(v) => setF((x) => void (x.modo !== 'EXPOSICAO' && (x.pctObra = v ?? 0)))} />
                </CampoV2>
              )}
              <CampoV2 rotulo="Juros" dica="% ao mês" calculado={`equivale a ${pct(aa(f.jurosAm), 2)} ao ano`}>
                <NumInput valor={f.jurosAm} escala={100} casas={4} onChange={(v) => setF((x) => void (x.jurosAm = v ?? 0))} />
              </CampoV2>
              <CampoV2 rotulo="Juros ao ano" dica="% a.a." ajuda="Digite a taxa anual para o sistema converter na mensal equivalente." calculado={`= ${pct(f.jurosAm, 4)} ao mês`}>
                <NumInput valor={Math.round(aa(f.jurosAm) * 1e6) / 1e6} escala={100} casas={3} onChange={(v) => v !== undefined && setF((x) => void (x.jurosAm = am(v)))} />
              </CampoV2>
              <CampoV2 rotulo="Custos embutidos" dica="% de cada liberação" ajuda="TAC, seguros, avaliação e outros custos cobrados sobre cada liberação." calculado={`= ${moeda(custosEmb)}`}>
                <NumInput valor={f.custoEmbutidoPct} escala={100} vazioPermitido onChange={(v) => setF((x) => void (x.custoEmbutidoPct = v || undefined))} />
              </CampoV2>
              <CampoV2
                rotulo="Quitação"
                dica="meses após a entrega"
                ajuda="Em branco, o saldo é quitado no primeiro repasse das linhas de venda."
                calculado={rf ? data(rf.mesQuitacao) : ''}
              >
                <NumInput
                  valor={f.quitacaoMesesAposObra}
                  casas={0}
                  vazioPermitido
                  onChange={(v) => setF((x) => void (x.quitacaoMesesAposObra = v === undefined ? undefined : Math.max(0, Math.round(v))))}
                />
              </CampoV2>
              {f.modo !== 'EXPOSICAO' && (
                <CampoV2
                  rotulo="Amortizar com os repasses"
                  dica="% de cada repasse"
                  ajuda="Parte de cada repasse recebido usada para abater o saldo antes da quitação. Em branco, o saldo é quitado de uma vez."
                >
                  <NumInput
                    valor={f.amortizacaoRepassePct}
                    escala={100}
                    vazioPermitido
                    onChange={(v) => setF((x) => void (x.modo !== 'EXPOSICAO' && (x.amortizacaoRepassePct = v || undefined)))}
                  />
                </CampoV2>
              )}
            </GradeCampos>
            {f.modo !== 'EXPOSICAO' && (
              <div className="subbloco">
                <h4>Travas de liberação</h4>
                <label className="liga">
                  <input
                    type="checkbox"
                    checked={!!f.travas}
                    onChange={(ev) => setF((x) => void (x.modo !== 'EXPOSICAO' && (x.travas = ev.target.checked ? { avancoObraMin: 0.1, vendasMin: 0.3 } : undefined)))}
                  />{' '}
                  O banco só libera depois de um avanço de obra e de vendas mínimos
                </label>
                {f.travas && (
                  <GradeCampos colunas={4}>
                    <CampoV2 rotulo="Obra executada" dica="% mínimo">
                      <NumInput valor={f.travas.avancoObraMin} escala={100} onChange={(v) => setF((x) => void (x.modo !== 'EXPOSICAO' && x.travas && (x.travas.avancoObraMin = v ?? 0)))} />
                    </CampoV2>
                    <CampoV2 rotulo="Vendas" dica="% mínimo do VGV à venda">
                      <NumInput valor={f.travas.vendasMin} escala={100} onChange={(v) => setF((x) => void (x.modo !== 'EXPOSICAO' && x.travas && (x.travas.vendasMin = v ?? 0)))} />
                    </CampoV2>
                  </GradeCampos>
                )}
              </div>
            )}
            {rf && fl && (
              <div className="subbloco">
                <h4>Resultado do financiamento</h4>
                <div className="indicadores-linha">
                  <span>
                    Liberado: <b>{moeda(liberado)}</b>
                  </span>
                  <span>
                    Primeira liberação: <b>{rf.mesPrimeiraLiberacao ? rotuloMesLongo(e.mesBase, rf.mesPrimeiraLiberacao) : 'nunca'}</b>
                  </span>
                  <span>
                    Maior saldo devedor: <b>{moeda(rf.saldoMaximo)}</b>
                  </span>
                  <span>
                    Juros pagos: <b>{moeda(juros)}</b>
                  </span>
                  <span>
                    Custos embutidos: <b>{moeda(custosEmb)}</b>
                  </span>
                  <span>
                    Custo total do crédito: <b>{moeda(juros + custosEmb)}</b> {liberado ? `(${pct((juros + custosEmb) / liberado, 1)} do liberado)` : ''}
                  </span>
                  <span>
                    Quitação: <b>{rotuloMesLongo(e.mesBase, rf.mesQuitacao)}</b>
                  </span>
                </div>
                {rf.naoQuitado > 0.5 && <p className="alerta-v2">Ficam {moeda(rf.naoQuitado)} sem quitar dentro do estudo.</p>}
                <GraficoLinhas mesBase={e.mesBase} series={[{ nome: 'Saldo devedor', cor: '#2F5DA8', valores: rf.saldoDevedor }]} altura={180} />
              </div>
            )}
          </>
        )}
      </Bloco>

      <Bloco
        n={3}
        titulo="Investidores"
        subtitulo="Quem aporta dinheiro no empreendimento e como é devolvido."
        acoes={
          <button
            className="botao leve"
            onClick={() =>
              set(
                (d) =>
                  void (d.investidores ??= []).push({
                    nome: `Investidor ${(d.investidores?.length ?? 0) + 1}`,
                    aportes: [{ mes: d.obra.mesInicio, valor: 0 }],
                    remuneracaoAa: 0.12,
                    mesPrimeiroPagamento: mesFimObra + 1,
                    nParcelas: 1,
                  }),
              )
            }
          >
            + investidor
          </button>
        }
      >
        {!invs.length && <p className="cinza">Nenhum investidor. O caixa que faltar sai da empresa.</p>}
        {invs.map((inv, k) => (
          <CartaoInvestidor
            key={k}
            inv={inv}
            item={ri?.itens[k]}
            e={e}
            setInv={(fn) => set((d) => void fn(d.investidores![k]))}
            remover={() =>
              void confirmar(`Remover ${inv.nome}?`, { confirmar: 'Remover', perigo: true, texto: 'Dá para desfazer com Ctrl+Z.' }).then(
                (ok) => ok && set((d) => void d.investidores!.splice(k, 1)),
              )
            }
          />
        ))}
        {ri && invs.length > 1 && (
          <table className="tabela-v2" style={{ maxWidth: 900 }}>
            <thead>
              <tr>
                <th>Investidor</th>
                <th className="dir">Aportado</th>
                <th className="dir">Devolvido</th>
                <th className="dir">Ganho</th>
                <th className="dir">Remuneração</th>
              </tr>
            </thead>
            <tbody>
              {ri.itens.map((x, k) => (
                <tr key={k}>
                  <td>{x.nome}</td>
                  <td className="dir">{moeda(x.capital)}</td>
                  <td className="dir">{moeda(x.capital + x.juros)}</td>
                  <td className="dir">{moeda(x.juros)}</td>
                  <td className="dir">{pct(invs[k].remuneracaoAa, 1)} a.a.</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>
                  <b>Total</b>
                </td>
                <td className="dir">{moeda(aportes)}</td>
                <td className="dir">{moeda(aportes + ri.juros)}</td>
                <td className="dir">{moeda(ri.juros)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}
        <p className="nota">
          O que os investidores recebem acima do aporte entra no resultado como despesa financeira (página{' '}
          <button className="link-v2" onClick={() => ir('resultado')}>
            Resultado
          </button>
          ).
        </p>
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Falta de caixa sem financiamento', valor: semCapital ? moeda(-semCapital.valor) : '—' },
          { rotulo: 'Banco', valor: moeda(liberado), nota: f ? `juros e custos ${moeda(juros + custosEmb)}` : 'sem financiamento' },
          { rotulo: 'Investidores', valor: moeda(aportes), nota: ri ? `remuneração ${moeda(ri.juros)}` : '' },
          {
            rotulo: 'Caixa próprio necessário',
            valor: comTudo ? moeda(-comTudo.valor) : '—',
            nota: comTudo?.mes ? `no pior mês, ${rotuloMesLongo(e.mesBase, comTudo.mes)}` : '',
          },
          {
            rotulo: 'Financiamento quitado',
            valor: !f ? '—' : rf && rf.naoQuitado > 0.5 ? 'não' : 'sim',
            estado: !f ? undefined : rf && rf.naoQuitado > 0.5 ? 'alerta' : 'ok',
            nota: rf && f ? rotuloMesLongo(e.mesBase, rf.mesQuitacao) : '',
          },
        ]}
      />
    </>
  );
}

function CartaoInvestidor(p: {
  inv: Investidor;
  item?: { capital: number; valorDevolucao: number; parcela: number; juros: number };
  e: Estudo;
  setInv: (f: (x: Investidor) => void) => void;
  remover: () => void;
}) {
  const { inv, item, e } = p;
  const mapa = Object.fromEntries(inv.aportes.map((a) => [a.mes, a.valor]));
  const ultimoAporte = Math.max(0, ...inv.aportes.map((a) => a.mes));
  return (
    <div className="quadro investidor">
      <div className="quadro-cab">
        <h4>{inv.nome}</h4>
        <button className="link-v2 perigo" onClick={p.remover}>
          remover
        </button>
      </div>
      <GradeCampos colunas={4}>
        <CampoV2 rotulo="Nome">
          <input value={inv.nome} onChange={(ev) => p.setInv((x) => void (x.nome = ev.target.value))} />
        </CampoV2>
        <CampoV2 rotulo="Remuneração" dica="% ao ano" calculado={`= ${pct(am(inv.remuneracaoAa), 3)} ao mês, juros compostos`}>
          <NumInput valor={inv.remuneracaoAa} escala={100} onChange={(v) => p.setInv((x) => void (x.remuneracaoAa = v ?? 0))} />
        </CampoV2>
        <CampoV2
          rotulo="Começa a devolver no"
          dica="mês"
          calculado={`mês ${inv.mesPrimeiroPagamento} · ${rotuloMesLongo(e.mesBase, inv.mesPrimeiroPagamento)}`}
          ajuda="Precisa ser depois do último aporte."
        >
          <NumInput valor={inv.mesPrimeiroPagamento} casas={0} onChange={(v) => p.setInv((x) => void (x.mesPrimeiroPagamento = Math.max(1, Math.round(v ?? 1))))} />
        </CampoV2>
        <CampoV2 rotulo="Parcelas da devolução" calculado={item ? `${inv.nParcelas} × ${moeda(item.parcela)}` : ''}>
          <NumInput valor={inv.nParcelas} casas={0} onChange={(v) => p.setInv((x) => void (x.nParcelas = Math.max(1, Math.round(v ?? 1))))} />
        </CampoV2>
      </GradeCampos>
      {ultimoAporte > inv.mesPrimeiroPagamento && <p className="alerta-v2">Há aporte depois do início da devolução: ajuste os meses.</p>}
      <div className="subtitulo-grade">Aportes (R$ por mês)</div>
      <TabelaMeses
        valor={mapa}
        mesBase={e.mesBase}
        rotulo="Aporte (R$)"
        onChange={(m) => p.setInv((x) => void (x.aportes = Object.entries(m).map(([mes, valor]) => ({ mes: Number(mes), valor }))))}
      />
      {item && (
        <div className="indicadores-linha">
          <span>
            Aportado: <b>{moeda(item.capital)}</b>
          </span>
          <span>
            Saldo no início da devolução: <b>{moeda(item.valorDevolucao)}</b>
          </span>
          <span>
            Recebe ao todo: <b>{moeda(item.capital + item.juros)}</b>
          </span>
          <span>
            Ganho: <b>{moeda(item.juros)}</b> {item.capital ? `(${pct(item.juros / item.capital, 1)} sobre o aportado)` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
