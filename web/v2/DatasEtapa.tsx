import type { ReactNode } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct } from '../formato';
import { NumInput } from '../ui';
import { BlocoCorrecao } from './BlocoCorrecao';
import { ETAPAS, type IdEtapa } from './etapas';
import { Bloco, CabecalhoEtapa, CampoV2, ComoFunciona, Conferencia, GradeCampos, RessalvasDaEtapa, rotuloMesLongo } from './moldura';

/** "2026-09" + 1 mês = "2026-10" (o input mostra o mês 1; o estudo guarda o mês anterior). */
function somarMes(aaaamm: string, n: number): string {
  const [a, m] = aaaamm.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export function DatasEtapa({ e, set, r, ir }: { e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null; ir: (id: IdEtapa) => void }) {
  const etapa = ETAPAS.find((x) => x.id === 'datas')!;
  const data = (m: number) => `mês ${m} · ${rotuloMesLongo(e.mesBase, m)}`;
  const primeiraVenda = r ? r.vendas.vendasLiquidas.findIndex((x) => x > 0.5) + 1 : 0;
  const tmaAm = (1 + e.tmaAa) ** (1 / 12) - 1;
  const i = r?.indicadores;
  const imp = r ? r.ressalvas.filter((x) => x.nivel === 'IMPEDITIVA').length : 0;
  const c = e.criterios ?? {};

  type Criterio = { nome: string; regra: ReactNode; valor: string; atende: boolean | null; explica: string };
  const criterios: Criterio[] = [
    {
      nome: 'TMA informada',
      regra: <>TMA maior que zero</>,
      valor: `${pct(e.tmaAa, 2)} a.a.`,
      atende: e.tmaAa > 0,
      explica: 'Sem TMA, VPL e TIR não têm com o que ser comparados.',
    },
    {
      nome: 'VPL não negativo',
      regra: <>VPL ≥ 0, descontado à TMA</>,
      valor: i ? moeda(i.vpl) : '—',
      atende: i ? i.vpl >= 0 : null,
      explica: 'O negócio precisa render pelo menos a TMA. É o critério principal.',
    },
    {
      nome: 'TIR modificada acima da TMA',
      regra: <>TIR mod. ≥ TMA</>,
      valor: i?.mirrAa != null ? `${pct(i.mirrAa, 1)} a.a.` : '—',
      atende: i ? i.mirrAa !== null && i.mirrAa >= e.tmaAa : null,
      explica: 'Confirma o VPL em forma de taxa.',
    },
    {
      nome: 'Margem mínima',
      regra: (
        <span className="com-sufixo">
          <NumInput
            valor={c.margemMinima}
            escala={100}
            vazioPermitido
            largura={90}
            onChange={(v) => set((d) => void ((d.criterios ??= {}).margemMinima = v || undefined))}
          />
          <span>% da receita líquida</span>
        </span>
      ),
      valor: r ? pct(r.dre.margemReceita, 1) : '—',
      atende: c.margemMinima === undefined || !r ? null : r.dre.margemReceita >= c.margemMinima,
      explica: 'Opcional. Em branco, a margem não entra na decisão.',
    },
    {
      nome: 'Exposição máxima aceitável',
      regra: (
        <span className="com-sufixo">
          <span>R$</span>
          <NumInput
            valor={c.exposicaoMaximaAceitavel}
            vazioPermitido
            largura={130}
            casas={0}
            onChange={(v) => set((d) => void ((d.criterios ??= {}).exposicaoMaximaAceitavel = v || undefined))}
          />
        </span>
      ),
      valor: i ? moeda(Math.abs(i.exposicaoMaxima)) : '—',
      atende: c.exposicaoMaximaAceitavel === undefined || !i ? null : -i.exposicaoMaxima <= c.exposicaoMaximaAceitavel,
      explica: 'Opcional. O caixa que a empresa aceita ter aplicado no pior mês.',
    },
    {
      nome: 'Sem pendências',
      regra: <>nenhuma ressalva impeditiva</>,
      valor: imp ? `${imp} pendência${imp > 1 ? 's' : ''}` : 'nenhuma',
      atende: r ? imp === 0 : null,
      explica: 'Pendências são dados incompletos ou incoerentes. Enquanto houver, a conclusão não vale.',
    },
  ];
  const avaliados = criterios.filter((x) => x.atende !== null);
  const atendidos = avaliados.filter((x) => x.atende).length;

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="datas" />
      <ComoFunciona>
        <p>
          O estudo é um cronograma mensal. O <b>mês 1</b> é o primeiro mês do estudo, e toda data das outras páginas (vendas, obra, parcelas, aportes) é contada
          a partir dele. Trocar o mês 1 desloca todas as datas, mas não muda nenhum valor: cada evento continua no mesmo número de mês.
        </p>
        <p>
          A <b>TMA</b> (taxa mínima de atratividade) é o retorno que você exigiria de outro investimento com risco parecido. Ela desconta o fluxo de caixa no
          VPL e é a régua da TIR. Os <b>critérios de decisão</b> dizem quando o estudo é classificado como viável.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="Identificação do estudo" subtitulo="Aparece no topo de todas as páginas e na lista de estudos. Não entra no cálculo.">
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Nome do empreendimento" largo>
            <input value={e.nome} onChange={(ev) => set((d) => void (d.nome = ev.target.value))} />
          </CampoV2>
          <CampoV2 rotulo="Local" dica="cidade / bairro">
            <input value={e.local ?? ''} onChange={(ev) => set((d) => void (d.local = ev.target.value || undefined))} />
          </CampoV2>
          <CampoV2 rotulo="Responsável">
            <input value={e.responsavel ?? ''} onChange={(ev) => set((d) => void (d.responsavel = ev.target.value || undefined))} />
          </CampoV2>
          <CampoV2 rotulo="Descrição" dica="o que este cenário testa" largo>
            <input
              value={e.descricao ?? ''}
              placeholder="ex.: preço +8%, obra em 36 meses"
              onChange={(ev) => set((d) => void (d.descricao = ev.target.value || undefined))}
            />
          </CampoV2>
        </GradeCampos>
      </Bloco>

      <Bloco n={2} titulo="Datas do estudo" subtitulo="Você define o mês 1. As demais datas vêm das outras páginas e aparecem aqui para conferência.">
        <div className="subtitulo-grade">Você preenche</div>
        <GradeCampos colunas={4}>
          <CampoV2 rotulo="Mês 1 do estudo" ajuda="Primeiro mês do cronograma. Todas as datas do estudo são contadas a partir dele." calculado={r ? `o estudo vai de ${rotuloMesLongo(e.mesBase, 1)} a ${rotuloMesLongo(e.mesBase, r.fluxo.meses)}` : ''}>
            <input type="month" value={somarMes(e.mesBase, 1)} onChange={(ev) => ev.target.value && set((d) => void (d.mesBase = somarMes(ev.target.value, -1)))} />
          </CampoV2>
          <CampoV2
            rotulo="Duração mínima"
            dica="meses"
            ajuda="Opcional. O estudo sempre vai até o último mês com movimento de caixa; use este campo só para estender além disso."
            calculado={r ? `o estudo tem ${r.fluxo.meses} meses` : ''}
          >
            <NumInput valor={e.horizonteMeses} vazioPermitido casas={0} onChange={(v) => set((d) => void (d.horizonteMeses = v ? Math.round(v) : undefined))} />
          </CampoV2>
        </GradeCampos>
        {r && (
          <>
            <div className="subtitulo-grade">Vem das outras páginas</div>
            <GradeCampos colunas={4}>
              <CampoV2 rotulo="1ª venda" leitura calculado={<>{primeiraVenda > 0 ? data(primeiraVenda) : 'sem vendas'}<small>definida em <button className="link-v2" onClick={() => ir('vendas')}>Vendas</button></small></>} />
              <CampoV2 rotulo="Início da obra" leitura calculado={<>{data(e.obra.mesInicio)}<small>definido em <button className="link-v2" onClick={() => ir('obra')}>Obra</button></small></>} />
              <CampoV2 rotulo="Entrega da obra" leitura calculado={<>{data(r.obra.mesFim)}<small>início + {e.obra.prazoMeses} meses de prazo</small></>} />
              <CampoV2 rotulo="Repasse" leitura calculado={<>{data(r.vendas.mesRepasse)}<small>entrega + meses do plano de pagamento</small></>} />
              <CampoV2 rotulo="Último mês do estudo" leitura calculado={<>{data(r.fluxo.meses)}<small>último mês com movimento de caixa</small></>} />
            </GradeCampos>
          </>
        )}
      </Bloco>

      <Bloco n={3} titulo="Taxa mínima de atratividade (TMA)" subtitulo="O retorno mínimo que o negócio precisa dar para valer a pena.">
        <GradeCampos colunas={4}>
          <CampoV2
            rotulo="TMA"
            dica="% ao ano"
            ajuda="Use o retorno da melhor alternativa com risco parecido (ex.: outro empreendimento, ou uma aplicação de referência mais um prêmio de risco)."
            calculado={`equivale a ${pct(tmaAm, 3)} ao mês`}
          >
            <NumInput valor={e.tmaAa} escala={100} onChange={(v) => set((d) => void (d.tmaAa = v ?? 0))} />
          </CampoV2>
          <CampoV2
            rotulo="A TMA é"
            ajuda="Nominal: inclui a inflação (use quando o estudo corrige valores por índice). Real: acima da inflação (use quando o estudo está todo a preços da data-base)."
            calculado={e.indexacao?.ativa ? 'o estudo corrige valores: use nominal' : 'o estudo está a preços da data-base: use real'}
          >
            <select value={e.tmaBase ?? ''} onChange={(ev) => set((d) => void (d.tmaBase = (ev.target.value || undefined) as 'NOMINAL' | 'REAL' | undefined))}>
              <option value="">não informado</option>
              <option value="NOMINAL">nominal (com inflação)</option>
              <option value="REAL">real (acima da inflação)</option>
            </select>
          </CampoV2>
        </GradeCampos>
        {e.tmaAa <= 0 && (
          <p className="alerta-v2">Com TMA zero, o VPL vira só a soma do caixa e não mede se o negócio vale a pena. Informe a TMA para a conclusão do estudo valer.</p>
        )}
      </Bloco>

      <BlocoCorrecao n={4} e={e} set={set} r={r} />

      <Bloco n={5} titulo="Critérios de decisão" subtitulo="O estudo é classificado como viável quando todos os critérios avaliados são atendidos.">
        <table className="tabela-v2 tabela-criterios">
          <thead>
            <tr>
              <th>Critério</th>
              <th>Regra</th>
              <th className="dir">Neste estudo</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {criterios.map((x) => (
              <tr key={x.nome}>
                <td>
                  <b>{x.nome}</b>
                  <div className="como">{x.explica}</div>
                </td>
                <td>{x.regra}</td>
                <td className="dir">{x.valor}</td>
                <td>
                  <span className={`criterio-status ${x.atende === null ? 'neutro' : x.atende ? 'ok' : 'nao'}`}>
                    {x.atende === null ? 'não avaliado' : x.atende ? '✓ atende' : '✕ não atende'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Mês 1', valor: rotuloMesLongo(e.mesBase, 1) },
          { rotulo: 'Duração do estudo', valor: r ? `${r.fluxo.meses} meses` : '—', nota: r ? `até ${rotuloMesLongo(e.mesBase, r.fluxo.meses)}` : '' },
          { rotulo: 'TMA', valor: `${pct(e.tmaAa, 2)} a.a.`, nota: `${pct(tmaAm, 3)} ao mês`, estado: e.tmaAa > 0 ? 'ok' : 'alerta' },
          {
            rotulo: 'Critérios atendidos',
            valor: `${atendidos} de ${avaliados.length}`,
            nota: atendidos === avaliados.length ? 'estudo viável pelos critérios' : 'ver a tabela acima',
            estado: atendidos === avaliados.length ? 'ok' : 'alerta',
          },
        ]}
      />
    </>
  );
}
