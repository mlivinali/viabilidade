import type { FinanciamentoProducao } from '../../src/motor/tipos';
import { moeda, pct } from '../formato';
import { Campo, Escolha, Grade, Lista, Moeda, Num, NumOpc, Pct, Secao, Texto } from '../ui';
import { TabelaMeses } from '../v2/TabelaMeses';
import type { PropsAba } from './comum';

export function Capital({ e, set, r }: PropsAba) {
  const f = e.financiamento;
  const modo = !f ? 'NENHUM' : (f.modo ?? 'PCT_OBRA');
  const setF = (n: FinanciamentoProducao | undefined) => set((d) => void (d.financiamento = n));
  return (
    <>
      <Secao titulo="Financiamento à produção">
        <Grade>
          <Escolha
            rotulo="Modalidade"
            valor={modo}
            opcoes={[
              ['NENHUM', 'Sem financiamento'],
              ['PCT_OBRA', '% do custo de obra'],
              ['EXPOSICAO', 'Linha para cobrir o caixa negativo'],
            ]}
            onChange={(m) =>
              setF(m === 'NENHUM' ? undefined : m === 'PCT_OBRA' ? { modo: 'PCT_OBRA', pctObra: 0.5, jurosAm: f?.jurosAm ?? 0.01 } : { modo: 'EXPOSICAO', limite: 0, jurosAm: f?.jurosAm ?? 0.01 })
            }
          />
          {f && <Pct rotulo="Juros ao mês" valor={f.jurosAm} onChange={(v) => setF({ ...f, jurosAm: v })} />}
          {f && <Pct rotulo="Custos embutidos" dica="TAC, seguros, avaliação: fração de cada liberação" valor={f.custoEmbutidoPct ?? 0} onChange={(v) => setF({ ...f, custoEmbutidoPct: v || undefined })} />}
          {f && (
            <NumOpc
              rotulo="Quitação: meses após a obra"
              dica="Vazio = no primeiro repasse"
              valor={f.quitacaoMesesAposObra}
              onChange={(v) => setF({ ...f, quitacaoMesesAposObra: v })}
            />
          )}
          {f && f.modo !== 'EXPOSICAO' && <Pct rotulo="% da obra financiado" valor={f.pctObra} onChange={(v) => setF({ ...f, pctObra: v })} />}
          {f && f.modo === 'EXPOSICAO' && <Moeda rotulo="Limite da linha" valor={f.limite} onChange={(v) => setF({ ...f, limite: v })} />}
          {f && f.modo === 'EXPOSICAO' && <NumOpc rotulo="Primeiro mês de saque" valor={f.mesInicio} onChange={(v) => setF({ ...f, mesInicio: v })} />}
        </Grade>
        {f && f.modo !== 'EXPOSICAO' && (
          <Grade>
            <Escolha
              rotulo="Travas de liberação"
              valor={f.travas ? 'SIM' : 'NAO'}
              opcoes={[
                ['NAO', 'Sem travas'],
                ['SIM', 'Avanço de obra e vendas mínimas'],
              ]}
              onChange={(v) => setF({ ...f, travas: v === 'SIM' ? { avancoObraMin: 0.1, vendasMin: 0.3 } : undefined })}
            />
            {f.travas && <Pct rotulo="Avanço mínimo da obra" valor={f.travas.avancoObraMin} onChange={(v) => setF({ ...f, travas: { ...f.travas!, avancoObraMin: v } })} />}
            {f.travas && <Pct rotulo="Vendas mínimas" valor={f.travas.vendasMin} onChange={(v) => setF({ ...f, travas: { ...f.travas!, vendasMin: v } })} />}
          </Grade>
        )}
        {f && r && (
          <p className="resumo">
            Liberado {moeda(r.financiamento.liberado.reduce((a, b) => a + b, 0))} · saldo máximo {moeda(r.financiamento.saldoMaximo)} · juros {moeda(r.dre.jurosProducao)} ·
            quitação no mês {r.financiamento.mesQuitacao}
            {r.financiamento.mesPrimeiraLiberacao ? <> · 1ª liberação no mês {r.financiamento.mesPrimeiraLiberacao}</> : <span className="alerta"> · nunca liberou</span>}
          </p>
        )}
      </Secao>

      <Secao titulo="Investidores" nota="Cada aporte rende a taxa anual (composta) até o primeiro pagamento; o saldo volta em parcelas iguais. Uma parcela = devolução de uma vez.">
        <Lista
          itens={e.investidores ?? []}
          onChange={(v) => set((d) => void (d.investidores = v))}
          novo={() => ({ nome: 'Investidor', aportes: [{ mes: 1, valor: 0 }], remuneracaoAa: 0.15, mesPrimeiroPagamento: 24, nParcelas: 1 })}
          rotuloNovo="investidor"
          render={(i, setI, k) => {
            const ri = r?.investidores.itens[k];
            return (
              <>
                <Grade>
                  <Texto rotulo="Nome" valor={i.nome} onChange={(v) => setI({ ...i, nome: v })} />
                  <Pct rotulo="Remuneração ao ano" valor={i.remuneracaoAa} onChange={(v) => setI({ ...i, remuneracaoAa: v })} />
                  <Num rotulo="Mês do 1º pagamento" valor={i.mesPrimeiroPagamento} onChange={(v) => setI({ ...i, mesPrimeiroPagamento: v })} />
                  <Num rotulo="Parcelas" valor={i.nParcelas} onChange={(v) => setI({ ...i, nParcelas: v })} />
                </Grade>
                <Campo rotulo="Aportes (R$ por mês)">
                  <TabelaMeses
                    valor={Object.fromEntries(i.aportes.map((a) => [a.mes, a.valor]))}
                    mesBase={e.mesBase}
                    onChange={(m) => setI({ ...i, aportes: Object.entries(m).map(([mes, valor]) => ({ mes: Number(mes), valor })) })}
                  />
                </Campo>
                {ri && (
                  <p className="resumo">
                    Capital {moeda(ri.capital)} · devolução {moeda(ri.valorDevolucao)} em {i.nParcelas}× de {moeda(ri.parcela)} · juros {moeda(ri.juros)}
                    {ri.capital > 0 && <> ({pct(ri.juros / ri.capital, 1)} do capital)</>}
                  </p>
                )}
              </>
            );
          }}
        />
      </Secao>
    </>
  );
}
