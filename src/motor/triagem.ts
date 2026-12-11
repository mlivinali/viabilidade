/**
 * Triagem de terreno: conta estática, sem fluxo de caixa, para decidir se vale abrir um estudo completo.
 * Não substitui a análise de legislação urbanística: os índices são informados pelo usuário.
 */
export interface EntradaTriagem {
  areaTerreno: number;
  /** Coeficiente de aproveitamento: área computável ÷ área do terreno. */
  coeficienteAproveitamento: number;
  /** Área construída total ÷ área computável (áreas não computáveis: garagens, lazer). Padrão 1. */
  fatorAreaConstruida?: number;
  /** Área privativa ÷ área construída total. */
  eficiencia: number;
  precoM2Privativo: number;
  /** Custo de obra por m² de área construída total. */
  custoM2Construido: number;
  /** Despesas sobre o VGV: marketing, comissões, impostos, taxas de administração e incorporação, financeiras. */
  despesasPctVgv: number;
  /** Margem alvo sobre o VGV. */
  margemAlvo: number;
  /** Valor pedido pelo terreno, se houver, para comparar. */
  valorPedido?: number;
}

export interface ResultadoTriagem {
  areaComputavel: number;
  areaConstruida: number;
  areaPrivativa: number;
  vgv: number;
  custoObra: number;
  despesas: number;
  lucroAlvo: number;
  /** Valor máximo do terreno (dinheiro ou permuta) que preserva a margem alvo. */
  terrenoMaximo: number;
  terrenoMaximoPctVgv: number;
  terrenoMaximoM2: number;
  obraPctVgv: number;
  /** Margem sobre o VGV se o terreno custar o valor pedido (null sem valor pedido). */
  margemComValorPedido: number | null;
  aprovado: boolean | null;
}

export function triagemTerreno(x: EntradaTriagem): ResultadoTriagem {
  const areaComputavel = x.areaTerreno * x.coeficienteAproveitamento;
  const areaConstruida = areaComputavel * (x.fatorAreaConstruida ?? 1);
  const areaPrivativa = areaConstruida * x.eficiencia;
  const vgv = areaPrivativa * x.precoM2Privativo;
  const custoObra = areaConstruida * x.custoM2Construido;
  const despesas = vgv * x.despesasPctVgv;
  const lucroAlvo = vgv * x.margemAlvo;
  const terrenoMaximo = vgv - custoObra - despesas - lucroAlvo;
  const margemComValorPedido = x.valorPedido === undefined || vgv <= 0 ? null : (vgv - custoObra - despesas - x.valorPedido) / vgv;
  return {
    areaComputavel,
    areaConstruida,
    areaPrivativa,
    vgv,
    custoObra,
    despesas,
    lucroAlvo,
    terrenoMaximo,
    terrenoMaximoPctVgv: vgv > 0 ? terrenoMaximo / vgv : 0,
    terrenoMaximoM2: x.areaTerreno > 0 ? terrenoMaximo / x.areaTerreno : 0,
    obraPctVgv: vgv > 0 ? custoObra / vgv : 0,
    margemComValorPedido,
    aprovado: x.valorPedido === undefined ? null : x.valorPedido <= terrenoMaximo,
  };
}
