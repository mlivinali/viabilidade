import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct, rotuloMes } from '../formato';
import { ETAPAS, ETAPA_DA_RESSALVA, ROTULO_SITUACAO, situacaoDaEtapa, type IdEtapa } from './etapas';
import { GraficoCaixa } from './GraficoCaixa';
import { Ajuda, Bloco, CabecalhoEtapa } from './moldura';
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
  const pelosNumeros = i.vpl >= 0 && (i.mirrAa === null || i.mirrAa >= e.tmaAa);
  const motivos = r.conclusao.motivos.filter((m) => !/ressalva/i.test(m));
  return (
    <>
      <CabecalhoEtapa etapa={ETAPAS[0]} />

      <section className={`veredito ${imp.length ? 'pendente' : viavel ? 'viavel' : 'inviavel'}`}>
        <div className="veredito-selo">
          <small>Conclusão do estudo</small>
          <b>{imp.length ? 'Ainda não conclusivo' : viavel ? 'Viável' : 'Não viável'}</b>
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
        </div>
      </section>

      <Bloco n={1} titulo="Os números que decidem" subtitulo="Os quatro primeiros respondem se vale a pena e quanto caixa o negócio exige. Os demais dão a escala.">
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
        <div className="numeros secundarios">
          <Numero rotulo="VGV bruto" valor={moeda(r.mix.vgvBruto)} nota={`${r.mix.unidades} unidades`} />
          <Numero rotulo="Receita líquida" valor={moeda(d.receitaLiquida)} nota="após permuta, descontos e distratos" />
          <Numero rotulo="Terreno + obra" valor={moeda(r.terreno.custoCaixa + r.obra.custoTotal)} nota={`obra ${pct(r.obra.custoTotal / (r.mix.vgvBruto || 1), 1)} do VGV`} />
          <Numero rotulo="TIR modificada" valor={i.mirrAa === null ? '—' : `${pct(i.mirrAa, 1)} a.a.`} nota={i.mirrAm === null ? '' : `${pct(i.mirrAm, 2)} ao mês`} />
        </div>
      </Bloco>

      <div className="duas-colunas">
        <Bloco n={2} titulo="Para onde vai o VGV" subtitulo="Cada real vendido: quanto fica em cada custo e quanto sobra de lucro.">
          <ParaOndeVaiOVgv r={r} />
        </Bloco>

        <Bloco n={3} titulo="Situação das etapas" subtitulo="Clique numa etapa para abrir. A ordem é a de preenchimento.">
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
      </div>

      <Bloco
        n={4}
        titulo="Caixa acumulado"
        subtitulo="Quanto dinheiro o negócio consome e quando devolve. Abaixo do zero é dinheiro que a incorporadora precisa pôr."
      >
        <GraficoCaixa r={r} e={e} />
      </Bloco>

      <Bloco n={5} titulo="Ressalvas" subtitulo="O que o estudo ainda não sustenta. As pendências impedem a conclusão; as observações merecem atenção.">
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
    </>
  );
}
