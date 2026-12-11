import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct, rotuloMes } from '../formato';
import { ETAPAS, ETAPA_DA_RESSALVA, ROTULO_SITUACAO, situacaoDaEtapa, type IdEtapa } from './etapas';
import { GraficoCaixa } from './GraficoCaixa';
import { Ajuda, Bloco, CabecalhoEtapa, LinhaDoTempo, type MarcoTempo } from './moldura';
import { destinoDoVgv, textoConclusao } from './vgv';

function Numero({ rotulo, valor, nota, ajuda, tom }: { rotulo: string; valor: string; nota?: string; ajuda?: string; tom?: 'bom' | 'ruim' }) {
  return (
    <div className={`numero ${tom ?? ''}`}>
      <span className="numero-rotulo">
        {rotulo}
        {ajuda && <Ajuda>{ajuda}</Ajuda>}
      </span>
      <span className="numero-valor">{valor}</span>
      {nota && <span className="numero-nota">{nota}</span>}
    </div>
  );
}

/** Família da tipologia: o nome até o primeiro " - " (ex.: "Tipologia 4 suítes - Casa suspensa - 70/30" → "Tipologia 4 suítes"). */
export const familia = (nome: string) => nome.split(/\s+-\s+/)[0].trim();

export function ComposicaoDoVgv({ e, r }: { e: Estudo; r: Resultado }) {
  const grupos = new Map<string, { valor: number; unid: number; area: number }>();
  for (const t of e.mix) {
    const g = grupos.get(familia(t.nome)) ?? { valor: 0, unid: 0, area: 0 };
    g.valor += t.quantidade * t.areaPrivativa * t.precoM2;
    g.unid += t.quantidade;
    g.area += t.quantidade * t.areaPrivativa;
    grupos.set(familia(t.nome), g);
  }
  const lista = [...grupos.entries()].sort((a, b) => b[1].valor - a[1].valor);
  const base = r.mix.vgvBruto || 1;
  const maior = Math.max(...lista.map(([, g]) => g.valor), 1);
  return (
    <div className="destino">
      {lista.map(([nome, g]) => (
        <div key={nome} className="destino-linha">
          <div className="destino-cab">
            <span className="destino-nome">{nome}</span>
            <span className="destino-pct">{pct(g.valor / base, 1)}</span>
            <span className="destino-valor">{moeda(g.valor)}</span>
          </div>
          <div className="destino-trilho">
            <div className="destino-barra" style={{ width: `${(g.valor / maior) * 100}%` }} />
          </div>
          <div className="destino-detalhe">
            <span>
              {g.unid} unid. · {g.area.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} m² · {moeda(g.area ? g.valor / g.area : 0)}/m² · ticket {moeda(g.unid ? g.valor / g.unid : 0)}
            </span>
          </div>
        </div>
      ))}
      <p className="nota-v2">Agrupado pelo nome da tipologia até o primeiro hífen. Preço de tabela, antes de permuta e descontos.</p>
    </div>
  );
}

/** Marcos e faixas da linha do tempo do estudo. */
export function marcosDoEstudo(r: Resultado, e: Estudo) {
  const vend = r.vendas.vendasLiquidas;
  const primeiraVenda = vend.findIndex((x) => x > 0.5) + 1;
  let ultimaVenda = 0;
  vend.forEach((x, k) => x > 0.5 && (ultimaVenda = k + 1));
  const aporte = r.fluxo.investidorAporte.findIndex((x) => Math.abs(x) > 0.5) + 1;
  const marcos: MarcoTempo[] = [
    { mes: 1, rotulo: 'Início do estudo', detalhe: 'mês base' },
    ...(primeiraVenda > 0 ? [{ mes: primeiraVenda, rotulo: '1ª venda', detalhe: 'início das vendas' }] : []),
    ...(aporte > 0 ? [{ mes: aporte, rotulo: '1º aporte', detalhe: 'investidor' }] : []),
    { mes: e.obra.mesInicio, rotulo: 'Início da obra' },
    { mes: r.obra.mesFim, rotulo: 'Entrega da obra', detalhe: `${e.obra.prazoMeses} meses de obra` },
    { mes: r.vendas.mesRepasse, rotulo: 'Repasse', detalhe: 'saldo dos compradores' },
    { mes: r.indicadores.mesExposicaoMaxima, rotulo: 'Pior mês do caixa' },
    ...(r.indicadores.paybackDefinitivo ? [{ mes: r.indicadores.paybackDefinitivo, rotulo: 'Payback' }] : []),
  ].filter((m) => m.mes >= 1);
  const faixas = [
    ...(primeiraVenda > 0 ? [{ de: primeiraVenda, ate: ultimaVenda, rotulo: 'Vendas', cor: 'var(--serie-terracota)' }] : []),
    { de: e.obra.mesInicio, ate: r.obra.mesFim, rotulo: 'Obra', cor: 'var(--serie-azul)' },
  ];
  return { marcos, faixas };
}

export function ParaOndeVaiOVgv({ r }: { r: Resultado }) {
  const fatias = destinoDoVgv(r);
  const base = r.mix.vgvBruto || 1;
  const maior = Math.max(...fatias.map((f) => Math.abs(f.valor)));
  return (
    <div className="destino">
      {fatias.map((f) => (
        <div key={f.grupo} className={`destino-linha ${f.destaque ? 'destaque' : ''}`}>
          <div className="destino-cab">
            <span className="destino-nome">{f.grupo}</span>
            <span className="destino-pct">{pct(f.valor / base, 1)}</span>
            <span className="destino-valor">{moeda(f.valor)}</span>
          </div>
          <div className="destino-trilho">
            <div className={`destino-barra ${f.valor < 0 ? 'neg' : ''}`} style={{ width: `${(Math.abs(f.valor) / maior) * 100}%` }} />
          </div>
          {f.detalhe.length > 1 && (
            <div className="destino-detalhe">
              {f.detalhe.map(([n, v]) => (
                <span key={n}>
                  {n} {moeda(v)}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
      <p className="nota-v2">Percentuais sobre o VGV bruto de {moeda(r.mix.vgvBruto)}. Os grupos somam 100% junto com o lucro.</p>
    </div>
  );
}

export function VisaoGeral({ r, e, ir }: { r: Resultado; e: Estudo; ir: (id: IdEtapa) => void }) {
  const i = r.indicadores;
  const d = r.dre;
  const imp = r.ressalvas.filter((x) => x.nivel === 'IMPEDITIVA');
  const obs = r.ressalvas.filter((x) => x.nivel === 'OBSERVACAO');
  const viavel = r.conclusao.viavel;
  // Com pendências, o selo diz o que os números indicam sem contar as próprias pendências.
  // Mesmos critérios do motor (VPL, TIR mod., margem e exposição definidos em Datas e critérios).
  const motivos = r.conclusao.motivos.filter((m) => !/ressalva/i.test(m));
  const pelosNumeros = motivos.length === 0;
  return (
    <>
      <CabecalhoEtapa etapa={ETAPAS[0]} />

      <section className={`veredito ${imp.length ? 'pendente' : viavel ? 'viavel' : 'inviavel'}`}>
        <div className="veredito-selo">
          <small>Conclusão do estudo</small>
          <b>
            {imp.length
              ? 'Ainda não conclusivo'
              : r.conclusao.classificacao === 'VIAVEL'
                ? 'Viável'
                : r.conclusao.classificacao === 'VIAVEL_COM_PENDENCIAS'
                  ? 'Viável, com critérios a definir'
                  : 'Não viável'}
          </b>
          {imp.length > 0 && (
            <span>
              {imp.length} pendência{imp.length > 1 ? 's' : ''} a resolver · pelos números atuais, {pelosNumeros ? 'viável' : 'não viável'}
            </span>
          )}
        </div>
        <div className="veredito-texto">
          {textoConclusao(r, e).map((t) => (
            <p key={t}>{t}</p>
          ))}
          {!viavel && motivos.length > 0 && (
            <ul>
              {motivos.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          {r.conclusao.criteriosPendentes.length > 0 && (
            <p className="veredito-criterios">
              Critérios ainda não definidos: {r.conclusao.criteriosPendentes.map((c) => c.replace(/\.$/, '').toLowerCase()).join('; ')}.{' '}
              <button className="link-v2" onClick={() => ir('datas')}>
                definir em Datas e critérios →
              </button>
            </p>
          )}
          {r.indexacao.ativa && (
            <p className="veredito-criterios">
              Correção monetária ligada: receita extra de {moeda(r.indexacao.receitaExtra)}, efeito líquido no lucro de {moeda(r.indexacao.efeitoLiquido)}.{' '}
              <button className="link-v2" onClick={() => ir('datas')}>
                ver a correção →
              </button>
            </p>
          )}
        </div>
      </section>

      <Bloco n={1} titulo="Linha do tempo" subtitulo="Quando cada coisa acontece. Os meses são contados a partir do mês base (mês 1).">
        {(() => {
          const t = marcosDoEstudo(r, e);
          return <LinhaDoTempo marcos={t.marcos} faixas={t.faixas} meses={r.fluxo.meses} mesBase={e.mesBase} />;
        })()}
      </Bloco>

      <Bloco n={2} titulo="Os números que decidem" subtitulo="Os quatro primeiros respondem se vale a pena e quanto caixa o negócio exige. Os demais dão a escala.">
        <div className="numeros principais">
          <Numero
            rotulo="Lucro"
            valor={moeda(d.lucroLiquido)}
            nota={`margem de ${pct(d.margemReceita, 1)} da receita líquida`}
            tom={d.lucroLiquido >= 0 ? 'bom' : 'ruim'}
            ajuda="Receita recebida menos todos os custos, despesas, impostos e o custo do capital. É igual ao caixa acumulado no fim do estudo."
          />
          <Numero
            rotulo="VPL"
            valor={moeda(i.vpl)}
            nota={`descontado a ${pct(e.tmaAa, 1)} ao ano (TMA)`}
            tom={i.vpl >= 0 ? 'bom' : 'ruim'}
            ajuda="Valor presente líquido: o fluxo de caixa trazido a valor de hoje pela taxa mínima de atratividade. Positivo quer dizer que o negócio rende mais que a alternativa."
          />
          <Numero
            rotulo="Exposição máxima"
            valor={moeda(Math.abs(i.exposicaoMaxima))}
            nota={`no mês ${i.mesExposicaoMaxima} · ${rotuloMes(e.mesBase, i.mesExposicaoMaxima)}`}
            ajuda="O pior saldo do caixa acumulado, já com banco e investidores: quanto a incorporadora precisa ter disponível."
          />
          <Numero
            rotulo="Payback"
            valor={i.paybackDefinitivo === null ? 'não ocorre' : rotuloMes(e.mesBase, i.paybackDefinitivo)}
            nota={i.paybackDefinitivo === null ? 'o caixa não volta a ficar positivo' : `mês ${i.paybackDefinitivo} do estudo`}
            tom={i.paybackDefinitivo === null ? 'ruim' : undefined}
            ajuda="Mês em que o caixa acumulado fica positivo e não volta mais a ficar negativo."
          />
        </div>
        <div className="numeros secundarios oito">
          <Numero rotulo="VGV bruto" valor={moeda(r.mix.vgvBruto)} nota={`${r.mix.unidades} unidades`} />
          <Numero rotulo="Receita líquida" valor={moeda(d.receitaLiquida)} nota="após permuta, descontos e distratos" />
          <Numero rotulo="Terreno + obra" valor={moeda(r.terreno.custoCaixa + r.obra.custoTotal)} nota={`obra ${pct(r.obra.custoTotal / (r.mix.vgvBruto || 1), 1)} do VGV`} />
          <Numero
            rotulo="TIR modificada"
            valor={i.mirrAa === null ? '—' : `${pct(i.mirrAa, 1)} a.a.`}
            nota={i.mirrAm === null ? '' : `${pct(i.mirrAm, 2)} ao mês`}
            ajuda="Taxa de retorno do fluxo, supondo que o dinheiro que entra é reaplicado à TMA e o que sai é financiado à TMA. Dá sempre um número só e é comparável à TMA."
          />
          <Numero rotulo="ROI" valor={pct(i.roi, 1)} nota="lucro ÷ tudo o que foi gasto" ajuda="Lucro dividido pela soma de custos, despesas e impostos sobre o lucro." />
          <Numero rotulo="Ticket médio" valor={moeda(r.mix.unidades ? r.mix.vgvBruto / r.mix.unidades : 0)} nota="VGV bruto ÷ unidades" />
          <Numero rotulo="Preço médio" valor={`${moeda(r.mix.precoMedioM2)}/m²`} nota={`${r.mix.areaPrivativa.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} m² privativos`} />
          <Numero rotulo="Custo da obra" valor={`${moeda(r.obra.custoM2Privativo)}/m²`} nota="por m² privativo" ajuda="Custo total da obra dividido pela área privativa (a área que se vende)." />
          <Numero
            rotulo="Lucro ÷ exposição"
            valor={i.retornoSobreExposicao === null ? '—' : pct(i.retornoSobreExposicao, 1)}
            nota="quanto o lucro paga o caixa exigido"
            ajuda="Lucro dividido pela exposição máxima. Mostra quanto o negócio devolve para cada real que a incorporadora precisa ter disponível no pior mês."
          />
          <Numero
            rotulo="Payback simples"
            valor={i.paybackSimples === null ? 'não ocorre' : rotuloMes(e.mesBase, i.paybackSimples)}
            nota={i.paybackSimples === null ? '' : `mês ${i.paybackSimples} · primeira vez positivo`}
            ajuda="Primeiro mês em que o caixa acumulado fica positivo, mesmo que volte a ficar negativo depois. O payback definitivo, acima, é o que não volta mais."
          />
          <Numero
            rotulo="Custo do capital"
            valor={moeda(d.jurosProducao + d.custosEmbutidos + d.jurosInvestidor)}
            nota="juros e custos do banco e dos investidores"
          />
          <Numero
            rotulo="Correção monetária"
            valor={r.indexacao.ativa ? moeda(r.indexacao.efeitoLiquido) : 'desligada'}
            nota={r.indexacao.ativa ? `receita extra ${moeda(r.indexacao.receitaExtra)}` : 'ligar em Datas e critérios'}
            ajuda="Efeito líquido da correção por índice (ex.: INCC) sobre o lucro: receita corrigida menos obra e despesas corrigidas."
          />
        </div>
      </Bloco>

      <div className="duas-colunas">
        <Bloco n={3} titulo="Para onde vai o VGV" subtitulo="Cada real vendido: quanto fica em cada custo e quanto sobra de lucro.">
          <ParaOndeVaiOVgv r={r} />
        </Bloco>

        <Bloco n={4} titulo="Composição do VGV" subtitulo="De onde vem o VGV: o peso de cada tipo de produto.">
          <ComposicaoDoVgv e={e} r={r} />
        </Bloco>
      </div>

      <Bloco
        n={5}
        titulo="Caixa acumulado"
        subtitulo="Quanto dinheiro o negócio consome e quando devolve. Abaixo do zero é dinheiro que a incorporadora precisa pôr."
      >
        <GraficoCaixa r={r} e={e} />
      </Bloco>

      <div className="duas-colunas">
        <Bloco n={6} titulo="Situação das etapas" subtitulo="Clique numa etapa para abrir. A ordem é a de preenchimento.">
          <table className="tabela-v2 situacao">
            <tbody>
              {ETAPAS.slice(1).map((et) => {
                const s = situacaoDaEtapa(r, et.id)!;
                return (
                  <tr key={et.id} onClick={() => ir(et.id)}>
                    <td>
                      <span className={`ponto ${s}`} /> {et.titulo}
                    </td>
                    <td className={`sit ${s}`}>{ROTULO_SITUACAO[s]}</td>
                    <td className="dir">{et.produz?.(r)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Bloco>

      <Bloco n={7} titulo="Ressalvas" subtitulo="O que o estudo ainda não sustenta. As pendências impedem a conclusão; as observações merecem atenção.">
        {!r.ressalvas.length && <p className="nota-v2">Nenhuma ressalva.</p>}
        {[
          ['Pendências', imp, 'imp'] as const,
          ['Observações', obs, 'obs'] as const,
        ].map(([t, lista, cls]) =>
          lista.length ? (
            <div key={t} className={`ressalvas-v2 ${cls}`}>
              <h3>
                {t} ({lista.length})
              </h3>
              {lista.map((x) => {
                const alvo = ETAPA_DA_RESSALVA[x.codigo];
                const et = ETAPAS.find((q) => q.id === alvo);
                return (
                  <div key={x.codigo + x.mensagem} className="ressalva">
                    <span className="ressalva-etapa">{et?.titulo ?? 'Estudo'}</span>
                    <span className="ressalva-msg">{x.mensagem}</span>
                    {et && (
                      <button className="link-v2" onClick={() => ir(et.id)}>
                        abrir etapa →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null,
        )}
      </Bloco>
      </div>
    </>
  );
}
