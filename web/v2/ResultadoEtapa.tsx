import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct, rotuloMes } from '../formato';
import { ETAPAS } from './etapas';
import { Bloco, CabecalhoEtapa, ComoFunciona, Conferencia, RessalvasDaEtapa } from './moldura';
import { FaixasDeReferencia } from './FaixasReferencia';
import { ComposicaoDoVgv, ParaOndeVaiOVgv } from './VisaoGeral';
import { textoConclusao } from './vgv';

type Linha = { tipo: 'grupo'; nome: string } | { tipo: 'item' | 'total'; nome: string; valor: number; antesDaReceita?: boolean };

export function ResultadoEtapa({ r, e, set }: { r: Resultado; e: Estudo; set: (f: (d: Estudo) => void) => void }) {
  const d = r.dre;
  const etapa = ETAPAS.find((x) => x.id === 'resultado')!;
  const naoRecebido = r.mix.vgvBruto - r.mix.vgvPermuta - d.receitaLiquida;
  const linhas: Linha[] = [
    { tipo: 'grupo', nome: 'Receita' },
    { tipo: 'item', nome: 'VGV bruto (tabela de todas as unidades)', valor: r.mix.vgvBruto, antesDaReceita: true },
    { tipo: 'item', nome: 'Permuta do terreno (unidades entregues)', valor: -r.mix.vgvPermuta, antesDaReceita: true },
    { tipo: 'item', nome: 'Descontos, distratos e estoque não vendido', valor: -naoRecebido, antesDaReceita: true },
    { tipo: 'total', nome: 'Receita líquida', valor: d.receitaLiquida },
    { tipo: 'grupo', nome: 'Custos' },
    { tipo: 'item', nome: 'Terreno (compra e despesas)', valor: -d.terreno },
    { tipo: 'item', nome: 'Obra', valor: -d.obra },
    { tipo: 'item', nome: 'Impostos sobre a receita', valor: -d.impostosReceita },
    { tipo: 'item', nome: 'Manutenção pós-obra', valor: -d.manutencao },
    { tipo: 'item', nome: 'Custo do distrato', valor: -d.custoDistrato },
    { tipo: 'total', nome: 'Lucro bruto', valor: d.lucroBruto },
    { tipo: 'grupo', nome: 'Despesas' },
    { tipo: 'item', nome: 'Marketing', valor: -d.marketing },
    { tipo: 'item', nome: 'Comissão de vendas', valor: -d.comissao },
    { tipo: 'item', nome: 'Taxa de administração da obra', valor: -d.taxaAdm },
    { tipo: 'item', nome: 'Taxa de incorporação', valor: -d.taxaIncorporacao },
    { tipo: 'item', nome: 'Juros do financiamento', valor: -d.jurosProducao },
    { tipo: 'item', nome: 'Custos do financiamento', valor: -d.custosEmbutidos },
    { tipo: 'item', nome: 'Remuneração de investidores', valor: -d.jurosInvestidor },
    { tipo: 'total', nome: 'Lucro operacional', valor: d.lucroOperacional },
    { tipo: 'item', nome: 'Impostos sobre o lucro', valor: -d.impostosLucro },
    { tipo: 'total', nome: 'Lucro líquido', valor: d.lucroLiquido },
  ];
  const semImpLucro = Math.abs(d.impostosLucro) < 0.5;
  const visiveis = linhas.filter((l) => (l.tipo !== 'item' || Math.abs(l.valor) > 0.5 || l.antesDaReceita) && !(semImpLucro && l.nome === 'Lucro operacional'));
  const maior = r.mix.vgvBruto || 1;
  const caixaFinal = r.fluxo.exposicaoTotalAcum[r.fluxo.meses - 1];
  const bate = Math.abs(caixaFinal - d.lucroLiquido) < 1;

  return (
    <>
      <CabecalhoEtapa etapa={etapa} />
      <RessalvasDaEtapa r={r} id="resultado" />
      <ComoFunciona>
        <p>
          O resultado parte do <b>VGV bruto</b> (todas as unidades a preço de tabela) e desconta o que nunca vira receita: as unidades dadas em permuta, os
          descontos, os distratos e o que fica sem vender. O que sobra é a <b>receita líquida</b>, a base dos percentuais da primeira coluna.
        </p>
        <p>
          Cada linha é a soma, mês a mês, do mesmo item no fluxo de caixa. Por isso o lucro líquido é exatamente o caixa que sobra no fim do estudo: não há
          competência diferente de caixa.
        </p>
        <p>
          <b>Custos</b> são o que o produto consome (terreno, obra, impostos sobre a venda). <b>Despesas</b> são o que custa vender, administrar e financiar o
          negócio. A separação só muda os subtotais; o lucro é o mesmo.
        </p>
      </ComoFunciona>

      <Bloco n={1} titulo="Demonstração do resultado" subtitulo="Da receita ao lucro, com o peso de cada linha sobre a receita líquida e sobre o VGV bruto.">
        <table className="tabela-v2 dre-v2">
          <thead>
            <tr>
              <th>Conta</th>
              <th className="dir">Valor</th>
              <th className="dir">% receita líquida</th>
              <th className="dir">% VGV bruto</th>
              <th className="barra-col" aria-hidden></th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l, k) =>
              l.tipo === 'grupo' ? (
                <tr key={k} className="grupo">
                  <td colSpan={5}>{l.nome}</td>
                </tr>
              ) : (
                <tr key={k} className={l.tipo === 'total' ? 'total' : ''}>
                  <td>{l.nome}</td>
                  <td className={`dir ${l.valor < -0.5 ? 'neg' : ''}`}>{l.valor < -0.5 ? `(${moeda(-l.valor)})` : moeda(l.valor)}</td>
                  <td className="dir cinza">{l.antesDaReceita ? '—' : pct(d.receitaLiquida ? Math.abs(l.valor) / d.receitaLiquida : 0, 1)}</td>
                  <td className="dir cinza">{pct(Math.abs(l.valor) / maior, 1)}</td>
                  <td className="barra-col">
                    <span className={`barra ${l.tipo === 'total' ? 'total' : ''}`} style={{ width: `${Math.min(100, (Math.abs(l.valor) / maior) * 100)}%` }} />
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </Bloco>

      <Bloco n={2} titulo="Indicadores do negócio" subtitulo="O que cada número mede, como é calculado e como ler no caso deste estudo.">
        <Indicadores r={r} e={e} />
      </Bloco>

      <div className="duas-colunas">
        <Bloco n={3} titulo="Para onde vai o VGV" subtitulo="O mesmo resultado, agrupado pelo destino de cada real vendido.">
          <ParaOndeVaiOVgv r={r} />
        </Bloco>
        <Bloco n={4} titulo="Composição do VGV" subtitulo="De onde vem a receita: o peso de cada tipo de produto.">
          <ComposicaoDoVgv e={e} r={r} />
        </Bloco>
      </div>

      <Bloco n={5} titulo="Leitura do resultado" subtitulo="O que os números dizem, em texto.">
          <div className="leitura">
            {textoConclusao(r, e).map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
      </Bloco>

      <Bloco n={6} titulo="Faixas de referência da empresa" subtitulo="Compare o estudo com os limites que a empresa considera saudáveis.">
        <FaixasDeReferencia e={e} set={set} r={r} />
      </Bloco>

      <Conferencia
        itens={[
          { rotulo: 'Receita líquida', valor: moeda(d.receitaLiquida), nota: `${pct(d.receitaLiquida / maior, 1)} do VGV bruto` },
          { rotulo: 'Lucro líquido', valor: moeda(d.lucroLiquido), estado: d.lucroLiquido >= 0 ? 'neutro' : 'alerta' },
          { rotulo: 'Margem sobre a receita', valor: pct(d.margemReceita, 1) },
          { rotulo: 'Margem sobre o VGV', valor: pct(d.margemVgvBruto, 1) },
          {
            rotulo: 'Lucro = caixa final',
            valor: bate ? 'confere' : moeda(caixaFinal - d.lucroLiquido),
            nota: bate ? 'resultado e fluxo de caixa fecham' : 'diferença entre caixa final e lucro',
            estado: bate ? 'ok' : 'alerta',
          },
        ]}
      />
    </>
  );
}

function Indicadores({ r, e }: { r: Resultado; e: Estudo }) {
  const i = r.indicadores;
  const d = r.dre;
  const tma = e.tmaAa;
  const cards: { titulo: string; valor: string; tom?: 'bom' | 'ruim'; oque: string; formula: string; leitura: string }[] = [
    {
      titulo: 'VPL (valor presente líquido)',
      valor: moeda(i.vpl),
      tom: i.vpl >= 0 ? 'bom' : 'ruim',
      oque: 'Quanto o negócio vale hoje, depois de pagar o custo de oportunidade do dinheiro (a TMA).',
      formula: 'VPL = Σ fluxo do mês ÷ (1 + TMA mensal)^mês',
      leitura:
        tma <= 0
          ? 'A TMA está em zero, então o VPL é só a soma do caixa sem desconto. Informe a TMA em Datas e critérios.'
          : i.vpl >= 0
            ? `Positivo: o negócio rende mais que ${pct(tma, 1)} ao ano.`
            : `Negativo: o negócio rende menos que ${pct(tma, 1)} ao ano.`,
    },
    {
      titulo: 'TIR modificada',
      valor: i.mirrAa === null ? '—' : `${pct(i.mirrAa, 1)} a.a.`,
      tom: i.mirrAa === null ? undefined : i.mirrAa >= tma ? 'bom' : 'ruim',
      oque: 'A taxa de retorno do negócio. O dinheiro que entra é considerado reaplicado à TMA, e o que sai é trazido a valor presente pela TMA, por isso o resultado é sempre um número só.',
      formula: 'TIR mod. = (VF das entradas ÷ VP das saídas)^(1/(meses − 1)) − 1, anualizada: (1 + mensal)¹² − 1',
      leitura: !i.tirConfiavel
        ? `A TIR comum não é mostrada: o fluxo troca de sinal ${i.trocasDeSinal} vezes, e com isso ela pode ter mais de um valor. A modificada não tem esse problema. Comparada à TMA de ${pct(tma, 1)} ao ano.`
        : i.tirAm !== null && i.mirrAm !== null && i.tirAm > 2 * i.mirrAm
          ? `A TIR comum dá ${pct((1 + i.tirAm) ** 12 - 1, 0)} ao ano porque o desembolso inicial é pequeno perto do que entra depois; ela supõe reinvestir tudo a essa mesma taxa. Use a modificada.`
          : `Comparada à TMA de ${pct(tma, 1)} ao ano.`,
    },
    {
      titulo: 'Exposição máxima de caixa',
      valor: moeda(Math.abs(i.exposicaoMaxima)),
      oque: 'O pior saldo do caixa acumulado, já com banco e investidores: o dinheiro que a incorporadora precisa ter disponível.',
      formula: 'mínimo do caixa acumulado (fluxo com banco e investidores)',
      leitura: `Acontece em ${rotuloMes(e.mesBase, i.mesExposicaoMaxima)} (mês ${i.mesExposicaoMaxima}). Antes de decidir, confira se esse valor cabe no caixa da empresa.`,
    },
    {
      titulo: 'Payback',
      valor: i.paybackDefinitivo === null ? 'não ocorre' : rotuloMes(e.mesBase, i.paybackDefinitivo),
      tom: i.paybackDefinitivo === null ? 'ruim' : undefined,
      oque: 'O mês em que o caixa acumulado fica positivo e não volta mais a ficar negativo.',
      formula: 'último mês em que o caixa acumulado passa de negativo para positivo',
      leitura:
        i.paybackSimples !== null && i.paybackSimples !== i.paybackDefinitivo
          ? `O caixa chega a ficar positivo antes, no mês ${i.paybackSimples}, mas depois volta a ficar negativo. O payback que vale é o definitivo.`
          : 'Quanto mais cedo, menor o tempo em que o dinheiro fica preso no negócio.',
    },
    {
      titulo: 'Margem',
      valor: pct(d.margemReceita, 1),
      tom: d.margemReceita >= 0 ? 'bom' : 'ruim',
      oque: 'Quanto do que foi recebido sobra como lucro.',
      formula: 'margem = lucro líquido ÷ receita líquida',
      leitura: `Sobre o VGV bruto, a margem é de ${pct(d.margemVgvBruto, 1)}.${e.criterios?.margemMinima ? ` O mínimo definido no estudo é ${pct(e.criterios.margemMinima, 1)}.` : ''}`,
    },
    {
      titulo: 'ROI',
      valor: pct(i.roi, 1),
      oque: 'O retorno sobre tudo o que foi gasto no negócio.',
      formula: 'ROI = lucro líquido ÷ (custos + despesas + impostos sobre o lucro)',
      leitura: 'Não considera quando o dinheiro sai e entra; para isso, use o VPL e a TIR.',
    },
  ];
  return (
    <div className="indicadores-v2">
      {cards.map((c) => (
        <div key={c.titulo} className="indicador">
          <header>
            <h3>{c.titulo}</h3>
            <span className={`valor ${c.tom ?? ''}`}>{c.valor}</span>
          </header>
          <p>{c.oque}</p>
          <div className="formula">{c.formula}</div>
          <p>{c.leitura}</p>
        </div>
      ))}
    </div>
  );
}
