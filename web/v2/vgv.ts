import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';
import { moeda, pct, rotuloMes } from '../formato';

export interface FatiaVgv {
  grupo: string;
  valor: number;
  detalhe: [string, number][];
  destaque?: boolean;
}

/**
 * Para onde vai o VGV bruto: grupos que somam 100% com o lucro.
 * Descontos, distrato e estoque não vendido = VGV bruto − permuta física − receita líquida
 * (a parte do VGV que nunca vira receita), mais o custo do distrato.
 */
export function destinoDoVgv(r: Resultado): FatiaVgv[] {
  const d = r.dre;
  const naoRecebido = r.mix.vgvBruto - r.mix.vgvPermuta - d.receitaLiquida;
  const fatias: FatiaVgv[] = [
    { grupo: 'Obra', valor: d.obra + d.taxaAdm + d.manutencao, detalhe: [['Construção', d.obra], ['Taxa de administração', d.taxaAdm], ['Manutenção pós-obra', d.manutencao]] },
    { grupo: 'Terreno', valor: d.terreno + r.mix.vgvPermuta, detalhe: [['Unidades em permuta', r.mix.vgvPermuta], ['Compra e despesas do terreno', d.terreno]] },
    { grupo: 'Comercial', valor: d.marketing + d.comissao, detalhe: [['Comissão de vendas', d.comissao], ['Marketing', d.marketing]] },
    { grupo: 'Taxa de incorporação', valor: d.taxaIncorporacao, detalhe: [] },
    { grupo: 'Impostos', valor: d.impostosReceita + d.impostosLucro, detalhe: [['Sobre a receita', d.impostosReceita], ['Sobre o lucro', d.impostosLucro]] },
    {
      grupo: 'Custo do capital',
      valor: d.jurosProducao + d.custosEmbutidos + d.jurosInvestidor,
      detalhe: [['Juros do financiamento', d.jurosProducao], ['Custos do financiamento', d.custosEmbutidos], ['Remuneração de investidores', d.jurosInvestidor]],
    },
    { grupo: 'Descontos, distratos e estoque', valor: naoRecebido + d.custoDistrato, detalhe: [['VGV que não vira receita', naoRecebido], ['Custo do distrato', d.custoDistrato]] },
    { grupo: 'Lucro', valor: d.lucroLiquido, detalhe: [], destaque: true },
  ];
  return fatias.map((f) => ({ ...f, detalhe: f.detalhe.filter(([, v]) => Math.abs(v) > 0.5) })).filter((f) => Math.abs(f.valor) > 0.5 || f.destaque);
}

/** Conclusão em texto corrido, com os números do estudo. */
export function textoConclusao(r: Resultado, e: Estudo): string[] {
  const i = r.indicadores;
  const d = r.dre;
  const p: string[] = [];
  const tma = pct(e.tmaAa, 1);
  if (i.vpl >= 0) p.push(`Descontado à taxa mínima de ${tma} ao ano, o negócio cria ${moeda(i.vpl)} de valor (VPL).`);
  else p.push(`Descontado à taxa mínima de ${tma} ao ano, o negócio destrói ${moeda(-i.vpl)} de valor (VPL negativo).`);
  if (i.mirrAa !== null) p.push(`A taxa de retorno (TIR modificada) é de ${pct(i.mirrAa, 1)} ao ano.`);
  p.push(`O lucro é de ${moeda(d.lucroLiquido)}, ${pct(d.margemReceita, 1)} da receita líquida e ${pct(d.margemVgvBruto, 1)} do VGV bruto.`);
  p.push(
    `No pior momento, em ${rotuloMes(e.mesBase, i.mesExposicaoMaxima)} (mês ${i.mesExposicaoMaxima}), o caixa fica ${moeda(Math.abs(i.exposicaoMaxima))} negativo, já contando banco e investidores: é o que a incorporadora precisa ter disponível.`,
  );
  p.push(
    i.paybackDefinitivo === null
      ? 'O caixa acumulado não volta a ficar positivo dentro do estudo.'
      : `O caixa acumulado fica positivo de vez em ${rotuloMes(e.mesBase, i.paybackDefinitivo)} (mês ${i.paybackDefinitivo}).`,
  );
  return p;
}
