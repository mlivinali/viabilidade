import type { Estudo } from './tipos';
import { calcularMix, calcularObra, calcularTerrenos, valorPermutaFinanceira, type ResultadoMix, type ResultadoObra, type ResultadoTerreno } from './produto';
import { migrar } from './migrar';
import { calcularVendas, resolverVelocidade, type ResultadoVendas } from './vendas';
import { mirr, paybackDefinitivo, paybackSimples, taxaMensal, tir, vpl } from './indicadores';
import { calcularDespesas, type ResultadoDespesas } from './despesas';
import { calcularFinanciamento, calcularInvestidores, mesQuitacaoPadrao, type ResultadoFinanciamento, type ResultadoInvestidores } from './financiamento';
import { acumulado, deMapa, lancar, soma, somar, ultimoMesMapa, zeros, type Vetor } from './vetor';

export const VERSAO_MOTOR = '0.6.1';

export type NivelRessalva = 'IMPEDITIVA' | 'OBSERVACAO';
export interface Ressalva {
  codigo: string;
  nivel: NivelRessalva;
  mensagem: string;
}

export interface Fluxo {
  meses: number;
  rotulos: string[];
  receita: Vetor;
  /** Cronograma do terreno somado à permuta financeira. */
  terreno: Vetor;
  permutaFinanceira: Vetor;
  obra: Vetor;
  marketing: Vetor;
  comissao: Vetor;
  custoDistrato: Vetor;
  impostosReceita: Vetor;
  impostosLucro: Vetor;
  taxaAdm: Vetor;
  manutencao: Vetor;
  taxaIncorporacao: Vetor;
  /** Receitas menos despesas operacionais, antes do financiamento. */
  saldoOperacional: Vetor;
  financiamentoLiberado: Vetor;
  financiamentoAmortizado: Vetor;
  jurosProducao: Vetor;
  custosEmbutidos: Vetor;
  saldoDevedorProducao: Vetor;
  investidorAporte: Vetor;
  investidorPagamento: Vetor;
  /** Fluxo com banco (base do VPL e da TIR). */
  exposicaoOperacional: Vetor;
  exposicaoOperacionalAcum: Vetor;
  /** Fluxo com banco e investidores (base da exposição máxima e do payback). */
  exposicaoTotal: Vetor;
  exposicaoTotalAcum: Vetor;
}

export interface Dre {
  receitaLiquida: number;
  terreno: number;
  obra: number;
  impostosReceita: number;
  manutencao: number;
  custoDistrato: number;
  custosOperacionais: number;
  lucroBruto: number;
  marketing: number;
  comissao: number;
  taxaAdm: number;
  taxaIncorporacao: number;
  jurosProducao: number;
  custosEmbutidos: number;
  jurosInvestidor: number;
  despesas: number;
  lucroOperacional: number;
  impostosLucro: number;
  lucroLiquido: number;
  margemReceita: number;
  margemVgvBruto: number;
}

export interface Indicadores {
  tmaAm: number;
  vpl: number;
  tirAm: number | null;
  mirrAm: number | null;
  mirrAa: number | null;
  exposicaoMaxima: number;
  mesExposicaoMaxima: number;
  paybackSimples: number | null;
  paybackDefinitivo: number | null;
  /** Lucro ÷ (custos operacionais + despesas + impostos sobre lucro). */
  roi: number;
}

export interface Conclusao {
  viavel: boolean;
  motivos: string[];
}

export interface Resultado {
  versaoMotor: string;
  mix: ResultadoMix;
  terreno: ResultadoTerreno;
  obra: ResultadoObra;
  vendas: ResultadoVendas;
  despesas: ResultadoDespesas;
  financiamento: ResultadoFinanciamento;
  investidores: ResultadoInvestidores;
  fluxo: Fluxo;
  dre: Dre;
  indicadores: Indicadores;
  ressalvas: Ressalva[];
  conclusao: Conclusao;
}

const TOL = 1e-6;
/** Números nas mensagens, no formato brasileiro. */
const fmt = (x: number, casas = 2) => x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
/** Tolerância para somas de frações digitadas (ex.: 6 × 16,6667% = 100,0002%). */
const TOL_FRACAO = 1e-4;

function rotuloMes(mesBase: string, m: number): string {
  const [a, mm] = mesBase.split('-').map(Number);
  const t = a * 12 + (mm - 1) + m;
  return `${String((t % 12) + 1).padStart(2, '0')}/${Math.floor(t / 12)}`;
}

function horizonte(e: Estudo): number {
  const fimObra = e.obra.mesInicio + e.obra.prazoMeses - 1;
  const candidatos = [
    e.horizonteMeses ?? 0,
    e.obra.manutencaoMes ?? fimObra + e.obra.manutencaoMesesAposFim,
    ...e.obra.verbas.map((v) => (v.pagamento ? v.pagamento.mesInicio + Math.max(1, v.pagamento.nParcelas) - 1 : 0)),
    ultimoMesMapa(e.obra.taxaAdmManual ?? {}),
    ...e.vendas.linhas.flatMap((l) => {
      const pl = typeof l.plano === 'string' ? e.catalogos?.planos?.[l.plano] : l.plano;
      const ultimaVenda = ultimoMesMapa(resolverVelocidade(e, l.velocidade).vendasPct);
      const np = pl?.nParcelas ?? {};
      const prazoParcelas = Math.max(0, (np.mensais ?? 0), 3 * (np.trimestrais ?? 0), 6 * (np.semestrais ?? 0), 12 * (np.anuais ?? 0));
      return (pl?.baloes ?? []).map((b) => b.mes).concat([
        fimObra + (pl?.repasseMesesAposObra ?? 0) + Math.max(1, pl?.repasseParcelas ?? 1) - 1,
        ultimaVenda + (pl?.carenciaMeses ?? 0) + prazoParcelas,
      ]);
    }),
    fimObra + (e.financiamento?.quitacaoMesesAposObra ?? 0),
    ...e.vendas.linhas.flatMap((l) => {
      const plano = typeof l.plano === 'string' ? e.catalogos?.planos?.[l.plano] : l.plano;
      return [fimObra + (plano?.repasseMesesAposObra ?? 0), ultimoMesMapa(resolverVelocidade(e, l.velocidade).vendasPct)];
    }),
    ultimoMesMapa(e.despesas.marketingDistribuicao),
    e.despesas.taxaIncorporacao.mesFim,
    ...(e.despesas.taxaIncorporacao.verbas ?? []).map((v) => v.mesInicio + Math.max(1, v.nParcelas) - 1),
    ...(e.despesas.comissoesExtras ?? []).map((x) =>
      x.forma === 'LIVRE'
        ? ultimoMesMapa(x.lancamentos)
        : x.forma === 'INTEGRAL'
          ? Math.max(0, ...e.vendas.linhas.map((l) => ultimoMesMapa(resolverVelocidade(e, l.velocidade).vendasPct))) + x.deslocamentoMeses
          : 0,
    ),
    ...e.terrenos.map((t) => Math.max(t.pagamento.mesEntrada, t.pagamento.nParcelas > 0 ? t.pagamento.mesPrimeiraParcela + t.pagamento.nParcelas - 1 : 0)),
    ...e.vendas.personalizadas.map((x) => ultimoMesMapa(x.recebimento)),
    ...(e.investidores ?? []).map((i) => i.mesPrimeiroPagamento + Math.max(1, i.nParcelas) - 1),
  ];
  return Math.max(...candidatos);
}

/** Calcula o estudo. Aceita qualquer versão conhecida do esquema (migra antes de calcular). */
export function calcular(doc: Estudo | unknown): Resultado {
  const e = migrar(doc);
  const H = horizonte(e);
  const mix = calcularMix(e);
  const terreno = calcularTerrenos(e, mix, H);
  const obra = calcularObra(e, H);
  const vendas = calcularVendas(e, mix, obra.mesFim, H);
  const ressalvas: Ressalva[] = [];

  // ---------------- permuta financeira: paga ao proprietário na proporção do recebimento das vendas
  const permutaFinanceiraTotal = e.terrenos.reduce((a, t) => a + valorPermutaFinanceira(t, mix), 0);
  const receitaTotal = soma(vendas.receita);
  const permutaFinanceira = vendas.receita.map((r) => (receitaTotal > 0 ? (r * permutaFinanceiraTotal) / receitaTotal : 0));
  const terrenoFluxo = somar(terreno.fluxo, permutaFinanceira);

  // ---------------- despesas comerciais e taxas
  const desp = calcularDespesas(e, mix, vendas, H);
  const { marketing, comissao, taxaIncorporacao } = desp;
  if (desp.taxaIncorporacaoEstouro > 0)
    ressalvas.push({
      codigo: 'TAXA_INCORP_ESTOURO',
      nivel: 'IMPEDITIVA',
      mensagem: `As verbas da taxa de incorporação superam o previsto em R$ ${fmt(desp.taxaIncorporacaoEstouro)}.`,
    });

  const aliq = (g: 'RECEITA' | 'LUCRO') => e.impostos.filter((i) => i.grupo === g).reduce((a, i) => a + i.aliquota, 0);
  const impostosReceita = vendas.receita.map((r) => r * aliq('RECEITA'));
  const impostosLucro = vendas.receita.map((r) => r * aliq('LUCRO'));

  const despesasOperacionais = somar(
    terrenoFluxo, obra.fluxo, marketing, comissao, vendas.custoDistrato, impostosReceita, impostosLucro,
    obra.taxaAdm, obra.manutencao, taxaIncorporacao,
  );
  const saldoOperacional = vendas.receita.map((r, i) => r - despesasOperacionais[i]);

  // ---------------- financiamento à produção
  const fin = calcularFinanciamento(
    e.financiamento,
    {
      saldoOperacional,
      obra: obra.fluxo,
      avancoObra: acumulado(obra.distribuicao),
      vendasAcumuladas: acumulado(vendas.vendasLiquidas).map((x) => (vendas.vgvPadrao > 0 ? x / vendas.vgvPadrao : 0)),
      mesInicioObra: e.obra.mesInicio,
      mesQuitacao: mesQuitacaoPadrao(e, obra.mesFim, vendas.mesRepasse),
    },
    H,
  );
  if (fin.naoQuitado > TOL)
    ressalvas.push({ codigo: 'FIN_NAO_QUITADO', nivel: 'IMPEDITIVA', mensagem: 'Financiamento à produção não é quitado dentro do horizonte.' });
  if (e.financiamento && fin.mesPrimeiraLiberacao === 0)
    ressalvas.push({ codigo: 'FIN_SEM_LIBERACAO', nivel: 'OBSERVACAO', mensagem: 'O financiamento à produção nunca é liberado (travas não atingidas ou sem déficit).' });
  const financiamentoLiberado = fin.liberado;
  const financiamentoAmortizado = fin.amortizado;
  const jurosProducao = fin.juros;
  const exposicaoOperacional = saldoOperacional.map(
    (s, i) => s + financiamentoLiberado[i] + jurosProducao[i] + financiamentoAmortizado[i] + fin.custosEmbutidos[i],
  );

  // ---------------- investidores
  const inv = calcularInvestidores(e.investidores, H);
  const investidorAporte = inv.aportes;
  const investidorPagamento = inv.pagamentos;
  const jurosInvestidor = inv.juros;
  const exposicaoTotal = exposicaoOperacional.map((x, i) => x + investidorAporte[i] - investidorPagamento[i]);

  const fluxo: Fluxo = {
    meses: H,
    rotulos: Array.from({ length: H }, (_, i) => rotuloMes(e.mesBase, i + 1)),
    receita: vendas.receita,
    terreno: terrenoFluxo,
    permutaFinanceira,
    obra: obra.fluxo,
    marketing,
    comissao,
    custoDistrato: vendas.custoDistrato,
    impostosReceita,
    impostosLucro,
    taxaAdm: obra.taxaAdm,
    manutencao: obra.manutencao,
    taxaIncorporacao,
    saldoOperacional,
    financiamentoLiberado,
    financiamentoAmortizado,
    jurosProducao,
    custosEmbutidos: fin.custosEmbutidos,
    saldoDevedorProducao: fin.saldoDevedor,
    investidorAporte,
    investidorPagamento,
    exposicaoOperacional,
    exposicaoOperacionalAcum: acumulado(exposicaoOperacional),
    exposicaoTotal,
    exposicaoTotalAcum: acumulado(exposicaoTotal),
  };

  // ---------------- DRE derivada do fluxo (cada linha é a soma do seu vetor)
  const dre = montarDre(fluxo, jurosInvestidor, mix.vgvBruto);

  // ---------------- indicadores
  const tmaAm = taxaMensal(e.tmaAa);
  const acum = fluxo.exposicaoTotalAcum;
  const exposicaoMaxima = Math.min(0, ...acum);
  const mirrAm = mirr(exposicaoOperacional, tmaAm);
  const custoTotal = dre.custosOperacionais + dre.despesas + dre.impostosLucro;
  const indicadores: Indicadores = {
    tmaAm,
    vpl: vpl(tmaAm, exposicaoOperacional),
    tirAm: tir(exposicaoOperacional),
    mirrAm,
    mirrAa: mirrAm === null ? null : (1 + mirrAm) ** 12 - 1,
    exposicaoMaxima,
    mesExposicaoMaxima: acum.indexOf(exposicaoMaxima) + 1,
    paybackSimples: paybackSimples(acum),
    paybackDefinitivo: paybackDefinitivo(acum),
    roi: custoTotal > 0 ? dre.lucroLiquido / custoTotal : 0,
  };

  ressalvas.push(...validar(e, mix, vendas, dre, fluxo));
  const conclusao = concluir(e, dre, indicadores, ressalvas);

  return { versaoMotor: VERSAO_MOTOR, mix, terreno, obra, vendas, despesas: desp, financiamento: fin, investidores: inv, fluxo, dre, indicadores, ressalvas, conclusao };
}

function montarDre(f: Fluxo, jurosInvestidor: number, vgvBruto: number): Dre {
  const receitaLiquida = soma(f.receita);
  const terreno = soma(f.terreno);
  const obra = soma(f.obra);
  const impostosReceita = soma(f.impostosReceita);
  const manutencao = soma(f.manutencao);
  const custoDistrato = soma(f.custoDistrato);
  const custosOperacionais = terreno + obra + impostosReceita + manutencao + custoDistrato;
  const lucroBruto = receitaLiquida - custosOperacionais;
  const marketing = soma(f.marketing);
  const comissao = soma(f.comissao);
  const taxaAdm = soma(f.taxaAdm);
  const taxaIncorporacao = soma(f.taxaIncorporacao);
  const jurosProducao = -soma(f.jurosProducao);
  const custosEmbutidos = -soma(f.custosEmbutidos);
  const despesas = marketing + comissao + taxaAdm + taxaIncorporacao + jurosProducao + custosEmbutidos + jurosInvestidor;
  const lucroOperacional = lucroBruto - despesas;
  const impostosLucro = soma(f.impostosLucro);
  const lucroLiquido = lucroOperacional - impostosLucro;
  return {
    receitaLiquida, terreno, obra, impostosReceita, manutencao, custoDistrato, custosOperacionais, lucroBruto,
    marketing, comissao, taxaAdm, taxaIncorporacao, jurosProducao, custosEmbutidos, jurosInvestidor, despesas, lucroOperacional,
    impostosLucro, lucroLiquido,
    margemReceita: receitaLiquida > 0 ? lucroLiquido / receitaLiquida : 0,
    margemVgvBruto: vgvBruto > 0 ? lucroLiquido / vgvBruto : 0,
  };
}

function validar(e: Estudo, mix: ResultadoMix, vendas: ResultadoVendas, dre: Dre, f: Fluxo): Ressalva[] {
  const r: Ressalva[] = [];
  const somaMapa = (m: Record<number, number>) => Object.values(m).reduce((a, b) => a + b, 0);
  const pct = (x: number) => `${fmt(x * 100)}%`;

  const mkt = somaMapa(e.despesas.marketingDistribuicao);
  if (Math.abs(mkt - 1) > TOL_FRACAO)
    r.push({ codigo: 'MKT_DISTRIBUICAO', nivel: 'IMPEDITIVA', mensagem: `A distribuição do marketing soma ${pct(mkt)}, não 100%.` });

  for (const l of vendas.linhas) {
    if (Math.abs(l.fracaoVendida - 1) > TOL_FRACAO)
      r.push({
        codigo: 'VENDAS_TOTAL',
        nivel: l.fracaoVendida > 1 + TOL_FRACAO ? 'IMPEDITIVA' : 'OBSERVACAO',
        mensagem: `Linha "${l.nome}": vendas líquidas de distrato somam ${pct(l.fracaoVendida)} do VGV da linha.`,
      });
    const pl = l.plano;
    const somaPlano =
      pl.sinalPct + pl.mensaisPct + (pl.trimestraisPct ?? 0) + pl.semestraisPct + pl.anuaisPct + (pl.baloes ?? []).reduce((a, b) => a + b.pct, 0);
    if (somaPlano > 1 + TOL)
      r.push({ codigo: 'PLANO_ACIMA_100', nivel: 'IMPEDITIVA', mensagem: `Linha "${l.nome}": o plano soma ${pct(somaPlano)} antes do repasse; os componentes foram reescalados para 100%.` });
    if (pl.contagemIntermediarias === 'LEGADO_PLANILHA')
      r.push({ codigo: 'CONTAGEM_LEGADO', nivel: 'OBSERVACAO', mensagem: `Linha "${l.nome}": intermediárias contadas pela regra legada da planilha.` });
    if (l.vgvTabela === 0)
      r.push({ codigo: 'LINHA_VAZIA', nivel: 'OBSERVACAO', mensagem: `Linha "${l.nome}" não tem unidades.` });
  }

  for (const p of e.vendas.personalizadas) {
    const s = somaMapa(p.recebimento);
    if (Math.abs(s - 1) > TOL)
      r.push({ codigo: 'PERSONALIZADA_RECEBIMENTO', nivel: 'IMPEDITIVA', mensagem: `O recebimento da venda personalizada (${p.tipologiaId}) soma ${pct(s)}.` });
  }

  const nome = (id: string) => e.mix.find((x) => x.id === id)?.nome ?? id;
  for (const [id, q] of Object.entries(vendas.unidadesExcedentes))
    r.push({ codigo: 'UNIDADES_EXCEDENTES', nivel: 'IMPEDITIVA', mensagem: `${nome(id)}: ${q} unidade(s) alocadas além do mix (linhas, permuta e personalizadas).` });
  for (const [id, q] of Object.entries(vendas.unidadesSemDestino))
    r.push({ codigo: 'UNIDADES_SEM_DESTINO', nivel: 'OBSERVACAO', mensagem: `${nome(id)}: ${q} unidade(s) sem linha de venda.` });

  if (mix.permutaPorValor > 0 && vendas.linhas.every((l) => l.vgvTabela === 0))
    r.push({ codigo: 'PERMUTA_SEM_LINHA', nivel: 'IMPEDITIVA', mensagem: 'Há permuta por valor, mas nenhuma linha de venda para absorvê-la.' });

  for (const t of e.terrenos)
    if (t.aquisicao !== 'COMPRA' && t.permuta.tipo === 'NENHUMA')
      r.push({ codigo: 'PERMUTA_INDEFINIDA', nivel: 'IMPEDITIVA', mensagem: `Terreno ${t.nome}: aquisição ${t.aquisicao} sem permuta definida.` });

  if (e.tmaAa <= 0)
    r.push({ codigo: 'TMA_ZERO', nivel: 'IMPEDITIVA', mensagem: 'TMA igual a zero: o VPL vira lucro nominal e não mede viabilidade.' });

  if (Math.abs(e.obra.areaPrivativa - mix.areaPrivativa) > 0.005 * mix.areaPrivativa)
    r.push({
      codigo: 'AREA_PRIVATIVA',
      nivel: 'OBSERVACAO',
      mensagem: `Área privativa da obra (${fmt(e.obra.areaPrivativa)} m²) difere da do mix (${fmt(mix.areaPrivativa)} m²).`,
    });

  // Invariante: a DRE vem do fluxo, então o lucro tem de bater com o caixa acumulado.
  const caixaFinal = f.exposicaoTotalAcum[f.meses - 1] ?? 0;
  const aportesLiquidos = soma(f.investidorAporte) - soma(f.investidorPagamento) + dre.jurosInvestidor;
  if (Math.abs(caixaFinal - aportesLiquidos - dre.lucroLiquido) > 0.01)
    r.push({ codigo: 'INVARIANTE_DRE_CAIXA', nivel: 'IMPEDITIVA', mensagem: 'DRE e caixa não fecham. Erro interno do motor.' });

  return r;
}

function concluir(e: Estudo, dre: Dre, ind: Indicadores, ressalvas: Ressalva[]): Conclusao {
  const motivos: string[] = [];
  if (ressalvas.some((r) => r.nivel === 'IMPEDITIVA')) motivos.push('Há ressalvas impeditivas.');
  if (e.tmaAa <= 0) motivos.push('TMA não informada.');
  if (ind.vpl < 0) motivos.push('VPL negativo à TMA.');
  if (ind.mirrAm === null || ind.mirrAm < ind.tmaAm) motivos.push('MIRR abaixo da TMA.');
  const c = e.criterios ?? {};
  if (c.margemMinima !== undefined && dre.margemReceita < c.margemMinima)
    motivos.push(`Margem de ${fmt(dre.margemReceita * 100)}% abaixo do mínimo de ${fmt(c.margemMinima * 100)}%.`);
  if (c.exposicaoMaximaAceitavel !== undefined && -ind.exposicaoMaxima > c.exposicaoMaximaAceitavel)
    motivos.push('Exposição máxima acima do limite aceitável.');
  return { viavel: motivos.length === 0, motivos };
}
