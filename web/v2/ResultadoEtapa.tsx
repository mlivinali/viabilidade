import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct } from '../formato';
import { ETAPAS } from './etapas';
import { Bloco, CabecalhoEtapa, ComoFunciona, Conferencia } from './moldura';
import { ParaOndeVaiOVgv } from './VisaoGeral';
import { textoConclusao } from './vgv';

type Linha = { tipo: 'grupo'; nome: string } | { tipo: 'item' | 'total'; nome: string; valor: number; antesDaReceita?: boolean };

export function ResultadoEtapa({ r, e }: { r: Resultado; e: Estudo }) {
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

      <div className="duas-colunas">
        <Bloco n={2} titulo="Para onde vai o VGV" subtitulo="O mesmo resultado, agrupado pelo destino de cada real vendido.">
          <ParaOndeVaiOVgv r={r} />
        </Bloco>
        <Bloco n={3} titulo="Leitura do resultado" subtitulo="O que os números dizem, em texto.">
          <div className="leitura">
            {textoConclusao(r, e).map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        </Bloco>
      </div>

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
