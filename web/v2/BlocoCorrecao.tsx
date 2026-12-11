import { useMemo } from 'react';
import { calcular, type Resultado } from '../../src/motor/calcular';
import type { Estudo, Indexacao } from '../../src/motor/tipos';
import { moeda, pct } from '../formato';
import { NumInput } from '../ui';
import { Bloco, CampoV2, GradeCampos, rotuloMesLongo } from './moldura';

const PADRAO: Indexacao = {
  ativa: true,
  indices: { INCC: { nome: 'INCC', taxaAa: 0 } },
  receita: { ativa: true, indice: 'INCC', mesInicio: 1, reajustarTabela: false },
  obra: { ativa: true, indice: 'INCC', mesInicio: 1 },
};

/**
 * Correção monetária (INCC ou outro índice): o usuário escolhe se corrige, qual índice, desde quando,
 * e vê quanto a correção acrescenta de receita e de custo, e o efeito no lucro e no VPL.
 */
export function BlocoCorrecao({ n, e, set, r }: { n: number; e: Estudo; set: (f: (d: Estudo) => void) => void; r: Resultado | null }) {
  const ix = e.indexacao;
  const ativa = !!ix?.ativa;
  const si = (f: (x: Indexacao) => void) => set((d) => void f((d.indexacao ??= structuredClone(PADRAO))));
  // Mesmo estudo sem correção, para mostrar o efeito no lucro e no VPL.
  const semCorrecao = useMemo(() => {
    if (!ativa) return null;
    try {
      return calcular({ ...e, indexacao: undefined });
    } catch {
      return null;
    }
  }, [e, ativa]);
  const ids = Object.keys(ix?.indices ?? {});
  const escolhaIndice = (valor: string, onChange: (v: string) => void) => (
    <select value={valor} onChange={(ev) => onChange(ev.target.value)}>
      {ids.map((id) => (
        <option key={id} value={id}>
          {ix!.indices[id].nome}
        </option>
      ))}
    </select>
  );
  const q = r?.indexacao;
  const data = (m?: number) => `mês ${m ?? 1} · ${rotuloMesLongo(e.mesBase, m ?? 1)}`;

  return (
    <Bloco
      n={n}
      titulo="Correção monetária (INCC)"
      subtitulo="Opcional. Corrige o saldo dos contratos de venda e o custo da obra por um índice, como o INCC."
    >
      <label className="liga">
        <input
          type="checkbox"
          checked={ativa}
          onChange={(ev) =>
            set((d) => {
              if (ev.target.checked) d.indexacao = d.indexacao ? { ...d.indexacao, ativa: true } : structuredClone(PADRAO);
              else if (d.indexacao) d.indexacao.ativa = false;
            })
          }
        />{' '}
        <b>Corrigir valores por índice</b>
        <span className="cinza"> · {ativa ? 'ligado: valores corrigidos conforme abaixo' : 'desligado: o estudo fica todo a preços da data-base'}</span>
      </label>

      {ativa && ix && (
        <>
          <div className="subbloco">
            <h4>Índices e projeção</h4>
            <p className="nota">
              Informe a variação anual que você espera para cada índice ao longo do estudo. O sistema não traz projeção pronta: use a sua referência (por
              exemplo, o INCC acumulado em 12 meses ou a projeção de mercado que você acompanha).
            </p>
            <table className="tabela-v2 compacta" style={{ maxWidth: 560 }}>
              <thead>
                <tr>
                  <th>Índice</th>
                  <th className="dir">Projeção (% ao ano)</th>
                  <th className="dir">Ao mês</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ids.map((id) => (
                  <tr key={id}>
                    <td>
                      <input value={ix.indices[id].nome} onChange={(ev) => si((x) => void (x.indices[id].nome = ev.target.value))} />
                    </td>
                    <td className="dir">
                      <NumInput valor={ix.indices[id].taxaAa} escala={100} casas={3} largura={80} onChange={(v) => si((x) => void (x.indices[id].taxaAa = v ?? 0))} />
                    </td>
                    <td className="dir cinza">{pct((1 + ix.indices[id].taxaAa) ** (1 / 12) - 1, 3)}</td>
                    <td>
                      {ids.length > 1 && (
                        <button
                          className="x"
                          title="Remover índice"
                          onClick={() =>
                            si((x) => {
                              delete x.indices[id];
                              const outro = Object.keys(x.indices)[0];
                              if (x.receita?.indice === id) x.receita.indice = outro;
                              if (x.obra?.indice === id) x.obra.indice = outro;
                              if (x.receita?.posChaves?.indice === id) x.receita.posChaves.indice = undefined;
                            })
                          }
                        >
                          ×
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              className="botao leve"
              onClick={() =>
                si((x) => {
                  let k = 2;
                  while (x.indices[`INDICE${k}`]) k++;
                  x.indices[`INDICE${k}`] = { nome: k === 2 ? 'IPCA' : `Índice ${k}`, taxaAa: 0 };
                })
              }
            >
              + índice
            </button>
            {ids.some((id) => ix.indices[id].taxaAa === 0) && <p className="alerta-v2">Há índice com projeção zero: a correção por ele não muda nada.</p>}
          </div>

          <div className="subbloco">
            <h4>Receita: saldo dos contratos de venda</h4>
            <label className="liga">
              <input type="checkbox" checked={!!ix.receita?.ativa} onChange={(ev) => si((x) => void (x.receita = { ...(x.receita ?? PADRAO.receita!), ativa: ev.target.checked }))} />{' '}
              Corrigir o saldo a receber das vendas
            </label>
            {ix.receita?.ativa && (
              <GradeCampos colunas={4}>
                <CampoV2 rotulo="Índice">{escolhaIndice(ix.receita.indice, (v) => si((x) => void (x.receita!.indice = v)))}</CampoV2>
                <CampoV2 rotulo="Corrige a partir do" dica="mês do estudo" ajuda="A correção de cada contrato começa na venda ou neste mês, o que vier depois, e vai até a entrega." calculado={data(ix.receita.mesInicio)}>
                  <NumInput valor={ix.receita.mesInicio ?? 1} casas={0} onChange={(v) => si((x) => void (x.receita!.mesInicio = Math.max(1, Math.round(v ?? 1))))} />
                </CampoV2>
                <CampoV2 rotulo="Reajustar a tabela de preços" ajuda="Liga a correção também do preço de tabela entre o mês de início e a venda (vendas feitas mais tarde saem por preço corrigido).">
                  <label className="liga">
                    <input type="checkbox" checked={!!ix.receita.reajustarTabela} onChange={(ev) => si((x) => void (x.receita!.reajustarTabela = ev.target.checked))} /> sim
                  </label>
                </CampoV2>
                <CampoV2
                  rotulo="Depois das chaves"
                  ajuda="Correção do saldo depois da entrega (ex.: IPCA + juros). Em branco, o saldo não é corrigido depois da entrega."
                >
                  <div className="linha-campos">
                    <select
                      value={ix.receita.posChaves?.indice ?? ''}
                      onChange={(ev) => si((x) => void (x.receita!.posChaves = { ...(x.receita!.posChaves ?? {}), indice: ev.target.value || undefined }))}
                    >
                      <option value="">sem índice</option>
                      {ids.map((id) => (
                        <option key={id} value={id}>
                          {ix.indices[id].nome}
                        </option>
                      ))}
                    </select>
                    <span>+</span>
                    <NumInput
                      valor={ix.receita.posChaves?.jurosAa}
                      escala={100}
                      vazioPermitido
                      largura={60}
                      onChange={(v) => si((x) => void (x.receita!.posChaves = { ...(x.receita!.posChaves ?? {}), jurosAa: v || undefined }))}
                    />
                    <span>% a.a.</span>
                  </div>
                </CampoV2>
              </GradeCampos>
            )}
          </div>

          <div className="subbloco">
            <h4>Custo: obra</h4>
            <label className="liga">
              <input type="checkbox" checked={!!ix.obra?.ativa} onChange={(ev) => si((x) => void (x.obra = { ...(x.obra ?? PADRAO.obra!), ativa: ev.target.checked }))} /> Corrigir
              o custo da obra (desembolsos, taxa de administração e manutenção)
            </label>
            {ix.obra?.ativa && (
              <GradeCampos colunas={4}>
                <CampoV2 rotulo="Índice">{escolhaIndice(ix.obra.indice, (v) => si((x) => void (x.obra!.indice = v)))}</CampoV2>
                <CampoV2 rotulo="Corrige a partir do" dica="mês do estudo" ajuda="Mês da data-base do orçamento da obra." calculado={data(ix.obra.mesInicio)}>
                  <NumInput valor={ix.obra.mesInicio ?? 1} casas={0} onChange={(v) => si((x) => void (x.obra!.mesInicio = Math.max(1, Math.round(v ?? 1))))} />
                </CampoV2>
              </GradeCampos>
            )}
            {ix.receita?.ativa && !ix.obra?.ativa && (
              <p className="alerta-v2">Só a receita está sendo corrigida. Se o custo da obra também sobe com o índice, o estudo fica otimista.</p>
            )}
          </div>

          {q && (
            <div className="subbloco">
              <h4>Quanto a correção muda o estudo</h4>
              <table className="tabela-v2" style={{ maxWidth: 720 }}>
                <tbody>
                  <tr>
                    <td>Receita extra: reajuste da tabela até a venda</td>
                    <td className="dir">{moeda(q.receitaExtraTabela)}</td>
                  </tr>
                  <tr>
                    <td>Receita extra: correção do saldo dos contratos</td>
                    <td className="dir">{moeda(q.receitaExtraSaldo)}</td>
                  </tr>
                  <tr className="destaque-linha">
                    <td>
                      <b>Receita extra total</b>
                    </td>
                    <td className="dir">
                      <b>{moeda(q.receitaExtra)}</b>
                    </td>
                  </tr>
                  <tr>
                    <td>(−) Obra corrigida</td>
                    <td className="dir">{moeda(-q.obraExtra)}</td>
                  </tr>
                  <tr>
                    <td>(−) Manutenção e taxa de administração corrigidas</td>
                    <td className="dir">{moeda(-(q.manutencaoExtra + q.taxaAdmExtra))}</td>
                  </tr>
                  <tr>
                    <td>(−) Impostos sobre a receita extra</td>
                    <td className="dir">{moeda(-q.impostosExtra)}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td>
                      <b>Efeito líquido no caixa</b>
                    </td>
                    <td className="dir">
                      <b>{moeda(q.efeitoLiquido)}</b>
                    </td>
                  </tr>
                </tfoot>
              </table>
              {semCorrecao && r && (
                <div className="indicadores-linha">
                  <span>
                    Lucro sem correção <b>{moeda(semCorrecao.dre.lucroLiquido)}</b> → com correção <b>{moeda(r.dre.lucroLiquido)}</b>
                  </span>
                  <span>
                    VPL sem correção <b>{moeda(semCorrecao.indicadores.vpl)}</b> → com correção <b>{moeda(r.indicadores.vpl)}</b>
                  </span>
                </div>
              )}
              <p className="nota">
                Comissões continuam sobre o valor de contrato; impostos incidem sobre a receita corrigida. Vendas personalizadas e terreno não são corrigidos. O
                efeito líquido não inclui a mudança nos juros de financiamento e investidores (essa aparece no lucro acima).
              </p>
            </div>
          )}
        </>
      )}
    </Bloco>
  );
}
