import type { Resultado } from '../../src/motor/calcular';
import { moeda, pct } from '../formato';

export type IdEtapa =
  | 'visao'
  | 'datas'
  | 'mix'
  | 'terreno'
  | 'obra'
  | 'vendas'
  | 'despesas'
  | 'capital'
  | 'fluxo'
  | 'resultado'
  | 'indicadores';

export interface Etapa {
  id: IdEtapa;
  fase: string;
  titulo: string;
  /** Uma linha: o que esta etapa responde. */
  pergunta: string;
  /** Número que a etapa produz, mostrado no menu e na visão geral. */
  produz?: (r: Resultado) => string;
  /** Tela já redesenhada (as demais ainda usam o conteúdo antigo dentro da moldura nova). */
  nova?: boolean;
}

/**
 * Ordem = ordem de preenchimento e de leitura. O produto vem antes do terreno porque quase tudo
 * (permuta, taxas, impostos) é calculado sobre o VGV; o fluxo de caixa vem antes do resultado
 * porque o lucro só faz sentido depois de ver o caixa que o produz.
 */
export const ETAPAS: Etapa[] = [
  { id: 'visao', fase: 'Visão geral', titulo: 'Visão geral', pergunta: 'O negócio fecha? O que ainda falta conferir?', nova: true },
  {
    id: 'datas',
    fase: '1 · Premissas',
    titulo: 'Datas e critérios',
    pergunta: 'Quando o estudo começa e qual retorno mínimo o negócio precisa dar.',
    produz: (r) => `${r.fluxo.meses} meses`,
    nova: true,
  },
  {
    id: 'mix',
    fase: '1 · Premissas',
    titulo: 'Produto e VGV',
    pergunta: 'O que será vendido e quanto vale.',
    produz: (r) => moeda(r.mix.vgvBruto),
    nova: true,
  },
  {
    id: 'terreno',
    fase: '2 · Terreno',
    titulo: 'Terreno',
    pergunta: 'Quanto custa o terreno, em dinheiro e em permuta, e quando é pago.',
    produz: (r) => moeda(r.terreno.custoCaixa + r.mix.vgvPermuta),
    nova: true,
  },
  {
    id: 'obra',
    fase: '3 · Obra',
    titulo: 'Obra',
    pergunta: 'Quanto custa construir, em quanto tempo e em que ritmo.',
    produz: (r) => moeda(r.obra.custoTotal),
    nova: true,
  },
  {
    id: 'vendas',
    fase: '4 · Comercial',
    titulo: 'Vendas',
    pergunta: 'Como e quando as unidades são vendidas, e quando o dinheiro entra.',
    produz: (r) => moeda(r.dre.receitaLiquida),
    nova: true,
  },
  {
    id: 'despesas',
    fase: '4 · Comercial',
    titulo: 'Despesas comerciais e impostos',
    pergunta: 'Marketing, comissão, taxa de incorporação e tributos.',
    produz: (r) => moeda(r.dre.marketing + r.dre.comissao + r.dre.taxaIncorporacao + r.dre.impostosReceita + r.dre.impostosLucro),
    nova: true,
  },
  {
    id: 'capital',
    fase: '5 · Capital',
    titulo: 'Financiamento e investidores',
    pergunta: 'De onde vem o dinheiro que falta no pior momento do caixa.',
    produz: (r) => moeda(r.dre.jurosProducao + r.dre.custosEmbutidos + r.dre.jurosInvestidor),
    nova: true,
  },
  {
    id: 'fluxo',
    fase: '6 · Resultado',
    titulo: 'Fluxo de caixa',
    pergunta: 'Entradas e saídas mês a mês, e quanto de caixa o negócio exige.',
    produz: (r) => `pior mês ${moeda(Math.abs(r.indicadores.exposicaoMaxima))}`,
    nova: true,
  },
  {
    id: 'resultado',
    fase: '6 · Resultado',
    titulo: 'Resultado do negócio',
    pergunta: 'Da receita ao lucro, e para onde vai cada real do VGV.',
    produz: (r) => `${moeda(r.dre.lucroLiquido)} · ${pct(r.dre.margemReceita, 1)}`,
    nova: true,
  },
  {
    id: 'indicadores',
    fase: '6 · Resultado',
    titulo: 'Indicadores e sensibilidade',
    pergunta: 'VPL, taxa de retorno, payback, e o que acontece se preço ou custo mudarem.',
    produz: (r) => moeda(r.indicadores.vpl),
    nova: true,
  },
];

/** Em que etapa cada ressalva do motor deve ser resolvida. */
export const ETAPA_DA_RESSALVA: Record<string, IdEtapa> = {
  AREA_PRIVATIVA: 'mix',
  CONTAGEM_LEGADO: 'vendas',
  DISTRATO_SEM_VENDA: 'vendas',
  FORA_FAIXA_REFERENCIA: 'resultado',
  INDEXACAO_SO_RECEITA: 'datas',
  REFORMA_REGIME_REGULAR: 'despesas',
  RET_ALIQUOTA: 'despesas',
  RET_SEM_AFETACAO: 'despesas',
  REVENDA_FORA_HORIZONTE: 'vendas',
  TMA_BASE: 'datas',
  FIN_NAO_QUITADO: 'capital',
  FIN_SEM_LIBERACAO: 'capital',
  INVARIANTE_DRE_CAIXA: 'resultado',
  LINHA_VAZIA: 'vendas',
  MKT_DISTRIBUICAO: 'despesas',
  PERMUTA_INDEFINIDA: 'terreno',
  PERMUTA_SEM_LINHA: 'vendas',
  PERSONALIZADA_RECEBIMENTO: 'vendas',
  TAXA_INCORP_ESTOURO: 'despesas',
  TMA_ZERO: 'datas',
  UNIDADES_EXCEDENTES: 'vendas',
  UNIDADES_SEM_DESTINO: 'vendas',
  VENDAS_TOTAL: 'vendas',
};

export type Situacao = 'ok' | 'atencao' | 'pendente';

export function situacaoDaEtapa(r: Resultado | null, id: IdEtapa): Situacao | null {
  if (!r || id === 'visao') return null;
  const minhas = r.ressalvas.filter((x) => (ETAPA_DA_RESSALVA[x.codigo] ?? 'visao') === id);
  if (minhas.some((x) => x.nivel === 'IMPEDITIVA')) return 'pendente';
  if (minhas.length) return 'atencao';
  return 'ok';
}

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  ok: 'conferido',
  atencao: 'com observação',
  pendente: 'pendente',
};
