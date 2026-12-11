/**
 * Esquema do estudo de viabilidade (documento de entrada do motor).
 *
 * Convenções:
 * - Valores monetários em R$ nominais; áreas em m²; taxas e percentuais como fração (0,045 = 4,5%).
 * - Meses são inteiros a partir de 1. O mês 1 é o mês seguinte a `mesBase` (mesma regra da planilha:
 *   "mês 1 = mês seguinte à data inicial").
 * - Distribuições mensais são mapas { mês: fração }.
 */

export const VERSAO_ESQUEMA = 2 as const;

export type MapaMensal = Record<number, number>;

export interface Estudo {
  versaoEsquema: typeof VERSAO_ESQUEMA;
  nome: string;
  /** Identificação (só informativa, não entra no cálculo). */
  local?: string;
  responsavel?: string;
  descricao?: string;
  /** Mês de referência no formato AAAA-MM. O mês 1 do fluxo é o seguinte. */
  mesBase: string;
  /** Horizonte mínimo em meses. O motor estende se houver movimento depois. */
  horizonteMeses?: number;
  /** Taxa mínima de atratividade ao ano, usada no VPL e na MIRR. */
  tmaAa: number;
  terrenos: Terreno[];
  mix: Tipologia[];
  catalogos?: Catalogos;
  obra: Obra;
  vendas: Vendas;
  despesas: Despesas;
  impostos: LinhaImposto[];
  financiamento?: FinanciamentoProducao;
  investidores?: Investidor[];
  /** Critérios da conclusão do estudo. */
  criterios?: CriteriosConclusao;
}

export interface CriteriosConclusao {
  /** Margem mínima (lucro ÷ receita líquida) para o estudo ser classificado como viável. */
  margemMinima?: number;
  /** Exposição máxima aceitável, em R$ (valor positivo). */
  exposicaoMaximaAceitavel?: number;
}

// ---------------------------------------------------------------- terreno

export type TipoAquisicao = 'COMPRA' | 'PERMUTA' | 'MISTA';

/**
 * Permuta do terreno.
 * - FISICA_PCT_VGV: fração do VGV bruto entregue em unidades (rateada por valor entre as linhas de venda).
 * - FISICA_UNIDADES: unidades específicas do mix entregues ao proprietário (saem da venda).
 * - FISICA_AREA: área privativa entregue, valorada ao preço médio por m² do mix.
 * - FINANCEIRA: fração do VGV paga em dinheiro ao proprietário, proporcional ao recebimento das vendas,
 *   com valor mínimo garantido.
 */
export type Permuta =
  | { tipo: 'NENHUMA' }
  | { tipo: 'FISICA_PCT_VGV'; pct: number }
  | { tipo: 'FISICA_UNIDADES'; unidades: QuantidadeTipologia[] }
  | { tipo: 'FISICA_AREA'; areaPrivativa: number }
  | { tipo: 'FINANCEIRA'; pct: number; base: BaseVgv; minimo: number };

export interface QuantidadeTipologia {
  tipologiaId: string;
  quantidade: number;
}

export interface Terreno {
  id: string;
  nome: string;
  area: number;
  valorM2: number;
  /** Valor por m² usado como base do ITBI (venal). */
  valorM2Itbi: number;
  /** Alíquota de ITBI + registro e escritura, sobre área × valorM2Itbi. */
  aliquotaItbiRegistro: number;
  outorga: number;
  /** Comissão de corretagem sobre o valor comercial do terreno. */
  comissaoTerrenoPct: number;
  /** Comissão sobre a permuta, aplicada sobre o valor permutado. */
  comissaoPermutaPct: number;
  aquisicao: TipoAquisicao;
  /** Parcela paga em dinheiro na aquisição MISTA. */
  valorDinheiroMista: number;
  permuta: Permuta;
  pagamento: PagamentoTerreno;
}

export interface PagamentoTerreno {
  mesEntrada: number;
  /** Valor da entrada. Se omitido, o custo inteiro vai na entrada. */
  valorEntrada?: number;
  nParcelas: number;
  mesPrimeiraParcela: number;
}

// ---------------------------------------------------------------- mix

export interface Tipologia {
  id: string;
  nome: string;
  quantidade: number;
  areaPrivativa: number;
  precoM2: number;
}

// ---------------------------------------------------------------- obra

export type Distribuicao =
  | { tipo: 'LINEAR' }
  /** Curva S logística: F(x) = x^a / (x^a + (1-x)^a). */
  | { tipo: 'CURVA_S'; expoente: number }
  /** Pesos por mês relativo da obra (1 = primeiro mês). Normalizados pelo motor. */
  | { tipo: 'MANUAL'; pesos: number[] };

export interface AreaObra {
  nome: string;
  area: number;
  coeficiente: number;
}

export interface Verba {
  nome: string;
  valor: number;
  /**
   * Pagamento próprio, fora da curva de obra (ex.: projetos pagos em parcelas antes da obra).
   * Sem este campo, a verba segue a distribuição da obra.
   */
  pagamento?: { mesInicio: number; nParcelas: number };
}

export interface Obra {
  mesInicio: number;
  prazoMeses: number;
  distribuicao: Distribuicao;
  /** Áreas reais por ambiente, incluindo a área privativa, com coeficiente de equivalência. */
  areas: AreaObra[];
  /** Área privativa usada nos indicadores de custo/m² privativo. */
  areaPrivativa: number;
  custoM2Equivalente: number;
  /** Projetos: R$/m² sobre a área total real. */
  projetosM2AreaTotal: number;
  /** Infraestrutura: R$/m² sobre a área do terreno. */
  infraM2Terreno: number;
  verbas: Verba[];
  manutencaoPctObra: number;
  /** Meses depois do último mês de obra em que a manutenção é lançada. */
  manutencaoMesesAposFim: number;
  /** Mês absoluto da manutenção; quando informado, prevalece sobre manutencaoMesesAposFim. */
  manutencaoMes?: number;
  taxaAdmPctObra: number;
  /**
   * Taxa de administração lançada manualmente, em R$ por mês. Quando informada, substitui
   * o percentual sobre o fluxo da obra (caixa e DRE usam o mesmo valor).
   */
  taxaAdmManual?: MapaMensal;
}

// ---------------------------------------------------------------- vendas

/**
 * Regra de contagem das parcelas semestrais e anuais.
 * - PRAZO_RESTANTE: parcelas que cabem entre a venda e o fim da obra (padrão).
 * - LEGADO_PLANILHA: reproduz a fórmula da planilha original, que ancora a contagem
 *   no mês 1 do fluxo e por isso gera menos parcelas (ver doc, erro P12).
 */
export type ContagemIntermediarias = 'PRAZO_RESTANTE' | 'LEGADO_PLANILHA';

export interface PlanoPagamento {
  sinalPct: number;
  mensaisPct: number;
  semestraisPct: number;
  anuaisPct: number;
  trimestraisPct?: number;
  /** Meses depois do fim da obra em que ocorre o repasse (financiamento do comprador). */
  repasseMesesAposObra: number;
  contagemIntermediarias: ContagemIntermediarias;
  /**
   * Número fixo de parcelas por periodicidade. Quando informado para um componente, ele deixa
   * de ser "até o fim da obra" e passa a ter exatamente n parcelas de pct/n:
   * mensais a partir do mês seguinte à venda; trimestrais/semestrais/anuais em k−1+período, k−1+2·período...
   * (k = mês da venda), sempre deslocadas pela carência.
   */
  nParcelas?: { mensais?: number; trimestrais?: number; semestrais?: number; anuais?: number };
  /**
   * FIM_OBRA: parcelas (de componentes com nParcelas) que cairiam depois do fim da obra não são
   * lançadas; o seu valor vai para o repasse. LIVRE (padrão): sem corte.
   */
  limite?: 'LIVRE' | 'FIM_OBRA';
  /** Meses de carência entre o sinal e o início das parcelas. */
  carenciaMeses?: number;
  /** Balões em mês absoluto; um balão anterior ao mês da venda vai para o repasse. */
  baloes?: { mes: number; pct: number }[];
  /** Repasse dividido em n parcelas mensais a partir do mês do repasse (padrão 1). */
  repasseParcelas?: number;
  /** Comissão automática das vendas feitas neste plano. */
  comissao?: ComissaoPlano;
}

export interface ComissaoPlano {
  /** Fração do valor vendido (líquido de distrato). */
  pct: number;
  /** VENDA: paga no mês da venda. RECEBIMENTO: acompanha o recebimento da linha. */
  forma: 'VENDA' | 'RECEBIMENTO';
}

export interface VendaPersonalizada {
  tipologiaId: string;
  quantidade: number;
  desconto: number;
  /** Fração do valor com desconto recebida em cada mês. */
  recebimento: MapaMensal;
}

export interface Velocidade {
  /** Fração do VGV da linha vendida em cada mês. */
  vendasPct: MapaMensal;
  /** Fração do VGV da linha distratada em cada mês. */
  distratosPct: MapaMensal;
}

/**
 * Linha de venda: um conjunto de unidades com plano de pagamento e velocidade próprios.
 * `unidades: 'RESTANTE'` = tudo o que não foi permutado, personalizado ou alocado em outra linha
 * (no máximo uma linha pode usar RESTANTE).
 */
export interface LinhaVenda {
  id: string;
  nome: string;
  unidades: QuantidadeTipologia[] | 'RESTANTE';
  /** Desconto comercial sobre o preço de tabela. */
  desconto: number;
  /** Plano inline ou id no catálogo de planos. */
  plano: PlanoPagamento | string;
  /** Velocidade inline ou id no catálogo de velocidades. */
  velocidade: Velocidade | string;
}

export interface Vendas {
  linhas: LinhaVenda[];
  personalizadas: VendaPersonalizada[];
  /** Custo do distrato como fração do valor distratado (multa paga, devolução etc.). */
  custoDistratoPct: number;
}

export interface Catalogos {
  planos?: Record<string, PlanoPagamento>;
  velocidades?: Record<string, Velocidade>;
}

// ---------------------------------------------------------------- despesas

export type BaseVgv = 'VGV_BRUTO' | 'VGV_LIQUIDO';

export interface Despesas {
  marketingPct: number;
  marketingBase: BaseVgv;
  marketingDistribuicao: MapaMensal;
  /**
   * Comissão geral sobre a receita recebida no mês (forma da planilha). Use 0 quando a comissão
   * estiver definida nos planos de pagamento ou em extras.
   */
  comissaoPct: number;
  comissoesExtras?: ComissaoExtra[];
  taxaIncorporacao: TaxaIncorporacao;
}

/**
 * Comissões e premiações adicionais.
 * - VSO: fração das vendas, no mês da venda.
 * - INTEGRAL: fração das vendas, paga `deslocamentoMeses` depois da venda.
 * - PARCIAL: fração do recebimento, acompanhando o recebimento.
 * - LIVRE: valores em R$ lançados nos meses informados.
 */
export type ComissaoExtra =
  | { nome: string; forma: 'VSO' | 'PARCIAL'; pct: number }
  | { nome: string; forma: 'INTEGRAL'; pct: number; deslocamentoMeses: number }
  | { nome: string; forma: 'LIVRE'; lancamentos: MapaMensal };

/**
 * Taxa de incorporação = pct × base.
 * - LINEAR (padrão): rateada igualmente entre mesInicio e mesFim.
 * - PCT_RECEITA: paga na proporção da receita recebida.
 * - VERBAS: verbas com cronograma próprio; o saldo não comprometido é rateado linearmente entre mesInicio e mesFim.
 */
export interface TaxaIncorporacao {
  pct: number;
  base: BaseVgv;
  mesInicio: number;
  mesFim: number;
  forma?: 'LINEAR' | 'PCT_RECEITA' | 'VERBAS';
  verbas?: VerbaCronograma[];
}

export interface VerbaCronograma {
  nome: string;
  valor: number;
  mesInicio: number;
  nParcelas: number;
}

export interface LinhaImposto {
  nome: string;
  aliquota: number;
  /** RECEITA entra nos custos operacionais; LUCRO entra depois do lucro operacional. Ambos incidem sobre a receita recebida. */
  grupo: 'RECEITA' | 'LUCRO';
}

// ---------------------------------------------------------------- capital

/**
 * Financiamento à produção.
 * - PCT_OBRA (padrão): o banco libera uma fração do custo de obra executado. Com travas, a primeira
 *   liberação só ocorre no mês em que o avanço acumulado da obra e as vendas líquidas acumuladas atingem
 *   os mínimos; nesse mês libera de uma vez a fração de tudo o que já foi executado.
 * - EXPOSICAO: linha rotativa. Saca o déficit de caixa do mês até o limite, amortiza com a sobra do mês.
 *   Déficits anteriores ao início da linha não são refinanciados.
 * Em ambos, juros sobre o saldo do mês anterior e quitação integral no mês de quitação.
 */
export type FinanciamentoProducao = FinanciamentoPctObra | FinanciamentoExposicao;

interface FinanciamentoBase {
  jurosAm: number;
  /** Meses depois do fim da obra em que o saldo é quitado. Padrão: o menor repasse entre as linhas de venda. */
  quitacaoMesesAposObra?: number;
  /** Custos embutidos (TAC, seguros, avaliação) como fração de cada liberação. */
  custoEmbutidoPct?: number;
}

export interface FinanciamentoPctObra extends FinanciamentoBase {
  modo?: 'PCT_OBRA';
  /** Fração do custo de obra de cada mês liberada pelo banco. */
  pctObra: number;
  travas?: {
    /** Avanço acumulado mínimo da obra (fração). */
    avancoObraMin: number;
    /** Vendas líquidas acumuladas mínimas, como fração do VGV à venda das linhas. */
    vendasMin: number;
  };
}

export interface FinanciamentoExposicao extends FinanciamentoBase {
  modo: 'EXPOSICAO';
  /** Saldo devedor máximo da linha, em R$. */
  limite: number;
  /** Primeiro mês em que a linha pode ser sacada. Padrão: início da obra. */
  mesInicio?: number;
}

export interface Aporte {
  mes: number;
  valor: number;
}

/**
 * Investidor: aportes em um ou mais meses, remuneração composta mensal equivalente à taxa anual.
 * A devolução começa em `mesPrimeiroPagamento`, em `nParcelas` parcelas iguais que já incluem os juros
 * do período de devolução (nParcelas = 1 é pagamento em bala).
 */
export interface Investidor {
  nome: string;
  aportes: Aporte[];
  remuneracaoAa: number;
  mesPrimeiroPagamento: number;
  nParcelas: number;
}
