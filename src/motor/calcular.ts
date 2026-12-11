import type { Estudo } from './tipos';
import { calcularMix, calcularObra, calcularTerrenos, valorPermutaFinanceira, type ResultadoMix, type ResultadoObra, type ResultadoTerreno } from './produto';
import { migrar } from './migrar';
import { calcularVendas, resolverVelocidade, type ResultadoVendas } from './vendas';
import { mirr, paybackDefinitivo, paybackSimples, taxaMensal, tir, vpl } from './indicadores';
import { calcularDespesas, type ResultadoDespesas } from './despesas';
import { calcularFinanciamento, calcularInvestidores, mesQuitacaoPadrao, type ResultadoFinanciamento, type ResultadoInvestidores } from './financiamento';
import { acumulado, deMapa, lancar, soma, somar, ultimoMesMapa, zeros, type Vetor } from './vetor';

export const VERSAO_MOTOR = '0.7.0';

export type NivelRessalva = 'IMPEDITIVA' | 'OBSERVACAO';
export interface Ressalva {
  codigo: string;
  nivel: NivelRessalva;
  mensagem: string;
}

export interface Fluxo {
  meses: number;
  rotulos: string[];
  /** Receita recebida, já com a correção monetária. */
  receita: Vetor;
  /** Correção monetária da receita (já incluída em `receita`). */
  correcaoReceita: Vetor;
  /** Correção monetária da obra (já incluída em `obra`). */
  correcaoObra: Vetor;
  /** Custo de carregar unidades prontas não vendidas. */
  custoEstoque: Vetor;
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
  custoEstoque: number;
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
  /** Lucro ÷ exposição máxima: quanto o projeto devolve por real de caixa próprio exposto. null sem exposição. */
  retornoSobreExposicao: number | null;
  /** VPL ÷ exposição máxima. null sem exposição. */
  vplSobreExposicao: number | null;
  /** Trocas de sinal do fluxo base da TIR. Com mais de uma, a TIR pode ter várias raízes. */
  trocasDeSinal: number;
  /** false quando a TIR não deve ser mostrada como indicador (mais de uma troca de sinal ou sem raiz). */
  tirConfiavel: boolean;
}

export type Classificacao = 'VIAVEL' | 'VIAVEL_COM_PENDENCIAS' | 'INVIAVEL';

export interface Conclusao {
  viavel: boolean;
  motivos: string[];
  /** VIAVEL_COM_PENDENCIAS: passa no VPL, mas faltam critérios (margem mínima, exposição aceitável). */
  classificacao: Classificacao;
  criteriosPendentes: string[];
}

export interface ResumoIndexacao {
  ativa: boolean;
  /** Receita extra total = tabela + saldo. */
  receitaExtra: number;
  receitaExtraTabela: number;
  receitaExtraSaldo: number;
  obraExtra: number;
  manutencaoExtra: number;
  /** Taxa de administração a mais por incidir sobre a obra corrigida (0 com taxa manual). */
  taxaAdmExtra: number;
  /** Impostos a mais por incidirem sobre a receita corrigida. */
  impostosExtra: number;
  /** receitaExtra − obraExtra − manutencaoExtra − taxaAdmExtra − impostosExtra. Não inclui o efeito nos juros. */
  efeitoLiquido: number;
}

export interface ItemReferencia {
  indicador: string;
  valor: number;
  min?: number;
  max?: number;
  dentro: boolean;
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
  indexacao: ResumoIndexacao;
  /** Comparação com as faixas de referência do estudo (vazio se não houver faixas). */
  referencias: ItemReferencia[];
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
    ...e.terrenos.flatMap((t) => [...(t.encargos ?? []), ...Object.values(t.cronogramas ?? {})].map((c) => (c ? c.mesInicio + Math.max(1, c.nParcelas) - 1 : 0))),
    ...[e.obra.projetosPagamento, e.obra.infraPagamento].map((c) => (c ? c.mesInicio + Math.max(1, c.nParcelas) - 1 : 0)),
    (e.obra.manutencaoMes ?? fimObra + e.obra.manutencaoMesesAposFim) + Math.max(1, e.obra.manutencaoParcelas ?? 1) - 1,
  ];
  let H = Math.max(...candidatos);
  // Atraso de inadimplentes e ciclo do distrato completo (devolução, revenda e novo plano) alongam o fluxo.
  const ina = e.vendas.inadimplencia;
  if (ina && ina.pct > 0) H += Math.max(0, Math.round(ina.atrasoMeses));
  const dz = e.vendas.distrato;
  if (dz?.modelo === 'COMPLETO') {
    const ultimoDistrato = Math.max(0, ...e.vendas.linhas.map((l) => ultimoMesMapa(resolverVelocidade(e, l.velocidade).distratosPct)));
    if (ultimoDistrato > 0) {
      const dev = dz.devolucao === 'HABITE_SE' ? Math.max(fimObra + 1, ultimoDistrato + 1) : ultimoDistrato + Math.max(1, Math.round(dz.devolucaoMeses ?? 6));
      let fimRevenda = 0;
      if (dz.revenda) {
        const r = ultimoDistrato + Math.max(1, Math.round(dz.revenda.mesesApos));
        const cauda = Math.max(
          0,
          ...e.vendas.linhas.map((l) => {
            const pl = typeof l.plano === 'string' ? e.catalogos?.planos?.[l.plano] : l.plano;
            const np = pl?.nParcelas ?? {};
            const prazo = Math.max(0, np.mensais ?? 0, 3 * (np.trimestrais ?? 0), 6 * (np.semestrais ?? 0), 12 * (np.anuais ?? 0)) + (pl?.carenciaMeses ?? 0);
            const repasse = fimObra + (pl?.repasseMesesAposObra ?? 0) + Math.max(1, pl?.repasseParcelas ?? 1) - 1;
            return Math.max(r + prazo, repasse, r + Math.max(1, pl?.repasseParcelas ?? 1) - 1) + (ina && ina.pct > 0 ? Math.max(0, Math.round(ina.atrasoMeses)) : 0);
          }),
        );
        fimRevenda = Math.max(r + 1, cauda);
      }
      H = Math.max(H, dev, fimRevenda);
    }
  }
  return H;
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
    obra.taxaAdm, obra.manutencao, taxaIncorporacao, vendas.custoEstoque,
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
      // Com amortização pelos repasses, a quitação padrão é o último mês com repasse.
      mesQuitacao:
        e.financiamento && 'amortizacaoRepassePct' in e.financiamento && e.financiamento.amortizacaoRepassePct && e.financiamento.quitacaoMesesAposObra === undefined
          ? Math.max(vendas.mesRepasse, vendas.repasse.reduce((u, x, i) => (x > 0 ? i + 1 : u), 0))
          : mesQuitacaoPadrao(e, obra.mesFim, vendas.mesRepasse),
      repasse: vendas.repasse,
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
    correcaoReceita: vendas.correcao,
    correcaoObra: obra.correcao,
    custoEstoque: vendas.custoEstoque,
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
  const vplValor = vpl(tmaAm, exposicaoOperacional);
  let trocasDeSinal = 0;
  let sinalAnterior = 0;
  for (const x of exposicaoOperacional) {
    const sg = Math.abs(x) < 0.005 ? 0 : Math.sign(x);
    if (sg !== 0 && sinalAnterior !== 0 && sg !== sinalAnterior) trocasDeSinal++;
    if (sg !== 0) sinalAnterior = sg;
  }
  const tirValor = tir(exposicaoOperacional);
  const temExposicao = exposicaoMaxima < -0.005;
  const indicadores: Indicadores = {
    tmaAm,
    vpl: vplValor,
    tirAm: tirValor,
    mirrAm,
    mirrAa: mirrAm === null ? null : (1 + mirrAm) ** 12 - 1,
    exposicaoMaxima,
    mesExposicaoMaxima: acum.indexOf(exposicaoMaxima) + 1,
    paybackSimples: paybackSimples(acum),
    paybackDefinitivo: paybackDefinitivo(acum),
    roi: custoTotal > 0 ? dre.lucroLiquido / custoTotal : 0,
    retornoSobreExposicao: temExposicao ? dre.lucroLiquido / -exposicaoMaxima : null,
    vplSobreExposicao: temExposicao ? vplValor / -exposicaoMaxima : null,
    trocasDeSinal,
    tirConfiavel: tirValor !== null && trocasDeSinal <= 1,
  };

  // ---------------- resumo da correção monetária
  const receitaExtraTabela = soma(vendas.correcaoTabela);
  const receitaExtraSaldo = soma(vendas.correcaoSaldo);
  const receitaExtra = receitaExtraTabela + receitaExtraSaldo;
  const obraExtra = soma(obra.correcao);
  const taxaAdmExtra = e.obra.taxaAdmManual ? 0 : obraExtra * e.obra.taxaAdmPctObra;
  const impostosExtra = receitaExtra * (aliq('RECEITA') + aliq('LUCRO'));
  const indexacao: ResumoIndexacao = {
    ativa: !!e.indexacao?.ativa && (!!e.indexacao.receita?.ativa || !!e.indexacao.obra?.ativa),
    receitaExtra,
    receitaExtraTabela,
    receitaExtraSaldo,
    obraExtra,
    manutencaoExtra: obra.correcaoManutencao,
    taxaAdmExtra,
    impostosExtra,
    efeitoLiquido: receitaExtra - obraExtra - obra.correcaoManutencao - taxaAdmExtra - impostosExtra,
  };

  // ---------------- faixas de referência
  const referencias: ItemReferencia[] = [];
  const fx = e.referencias;
  if (fx) {
    const item = (indicador: string, valor: number, min?: number, max?: number) => {
      if (min === undefined && max === undefined) return;
      referencias.push({ indicador, valor, min, max, dentro: (min === undefined || valor >= min - TOL) && (max === undefined || valor <= max + TOL) });
    };
    const terrenoTotal = terreno.custoCaixa + mix.vgvPermuta + permutaFinanceiraTotal;
    item('Terreno ÷ VGV bruto', mix.vgvBruto > 0 ? terrenoTotal / mix.vgvBruto : 0, undefined, fx.terrenoPctVgvMax);
    item('Obra ÷ VGV líquido', mix.vgvLiquido > 0 ? dre.obra / mix.vgvLiquido : 0, undefined, fx.obraPctVgvMax);
    item('Margem sobre a receita', dre.margemReceita, fx.margemMin, undefined);
    item('Eficiência do produto', obra.eficienciaProduto, fx.eficienciaMin, fx.eficienciaMax);
    item('Ticket médio', mix.unidades > 0 ? mix.vgvBruto / mix.unidades : 0, fx.ticketMin, fx.ticketMax);
    for (const x of referencias)
      if (!x.dentro)
        ressalvas.push({ codigo: 'FORA_FAIXA_REFERENCIA', nivel: 'OBSERVACAO', mensagem: `${x.indicador} fora da faixa de referência${fx.nome ? ` (${fx.nome})` : ''}.` });
  }

  ressalvas.push(...validar(e, mix, vendas, dre, fluxo));
  const conclusao = concluir(e, dre, indicadores, ressalvas);

  return { versaoMotor: VERSAO_MOTOR, mix, terreno, obra, vendas, despesas: desp, financiamento: fin, investidores: inv, fluxo, dre, indicadores, ressalvas, conclusao, indexacao, referencias };
}

function montarDre(f: Fluxo, jurosInvestidor: number, vgvBruto: number): Dre {
  const receitaLiquida = soma(f.receita);
  const terreno = soma(f.terreno);
  const obra = soma(f.obra);
  const impostosReceita = soma(f.impostosReceita);
  const manutencao = soma(f.manutencao);
  const custoDistrato = soma(f.custoDistrato);
  const custoEstoque = soma(f.custoEstoque);
  const custosOperacionais = terreno + obra + impostosReceita + manutencao + custoDistrato + custoEstoque;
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
    receitaLiquida, terreno, obra, impostosReceita, manutencao, custoDistrato, custoEstoque, custosOperacionais, lucroBruto,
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

  if (vendas.distratoSemVenda > 0.005)
    r.push({ codigo: 'DISTRATO_SEM_VENDA', nivel: 'IMPEDITIVA', mensagem: `Há R$ ${fmt(vendas.distratoSemVenda)} de distratos sem venda anterior para abater.` });
  if (vendas.revendaForaHorizonte > 0.005)
    r.push({ codigo: 'REVENDA_FORA_HORIZONTE', nivel: 'OBSERVACAO', mensagem: `R$ ${fmt(vendas.revendaForaHorizonte)} de unidades distratadas não chegam a ser revendidas no horizonte.` });

  // Correção monetária e base da TMA
  const ix = e.indexacao;
  const indexado = !!ix?.ativa && (!!ix.receita?.ativa || !!ix.obra?.ativa);
  if (indexado && ix!.receita?.ativa && !ix!.obra?.ativa)
    r.push({ codigo: 'INDEXACAO_SO_RECEITA', nivel: 'OBSERVACAO', mensagem: 'A receita está corrigida, mas o custo de obra não: o resultado fica otimista.' });
  if (indexado && e.tmaBase === 'REAL')
    r.push({ codigo: 'TMA_BASE', nivel: 'OBSERVACAO', mensagem: 'Fluxo com correção monetária (nominal) descontado por TMA real: informe a TMA nominal.' });
  if (!indexado && e.tmaBase === 'NOMINAL')
    r.push({ codigo: 'TMA_BASE', nivel: 'OBSERVACAO', mensagem: 'Fluxo em moeda constante descontado por TMA nominal: ative a correção monetária ou informe a TMA real.' });

  // Regime tributário
  const tb = e.tributacao;
  if (tb) {
    const ret = tb.regime === 'RET' || tb.regime === 'RET_INTERESSE_SOCIAL';
    if (ret && !tb.patrimonioAfetacao)
      r.push({ codigo: 'RET_SEM_AFETACAO', nivel: 'IMPEDITIVA', mensagem: 'RET informado sem patrimônio de afetação. O regime da Lei 10.931/2004 vale para incorporação afetada.' });
    const total = e.impostos.reduce((a, i) => a + i.aliquota, 0);
    if (tb.regime === 'RET' && Math.abs(total - 0.04) > TOL_FRACAO)
      r.push({ codigo: 'RET_ALIQUOTA', nivel: 'OBSERVACAO', mensagem: `RET informado, mas as alíquotas somam ${pct(total)} e não 4% da receita recebida (Lei 10.931/2004, art. 4º).` });
    if (ret && (tb.mesOpcaoRet ?? e.mesBase) >= '2029-01')
      r.push({
        codigo: 'REFORMA_REGIME_REGULAR',
        nivel: 'OBSERVACAO',
        mensagem: 'Opção pelo RET a partir de 2029: o recolhimento opcional de IBS e CBS do art. 485 da LC 214/2025 exige opção efetivada antes de 1º/1/2029. O regime regular não é calculado pelo motor.',
      });
  }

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
  // MIRR ≥ TMA é a mesma condição que VPL ≥ 0 (mesma taxa nos dois), por isso só o VPL é testado.
  if (ind.vpl < 0) motivos.push('VPL negativo à TMA.');
  if (dre.lucroLiquido <= 0) motivos.push('Lucro negativo ou nulo.');
  const c = e.criterios ?? {};
  const pendentes: string[] = [];
  if (c.margemMinima === undefined) pendentes.push('Margem mínima não definida.');
  else if (dre.margemReceita < c.margemMinima)
    motivos.push(`Margem de ${fmt(dre.margemReceita * 100)}% abaixo do mínimo de ${fmt(c.margemMinima * 100)}%.`);
  if (c.exposicaoMaximaAceitavel === undefined) pendentes.push('Exposição máxima aceitável não definida.');
  else if (-ind.exposicaoMaxima > c.exposicaoMaximaAceitavel) motivos.push('Exposição máxima acima do limite aceitável.');
  if (c.retornoMinimoSobreExposicao !== undefined && ind.retornoSobreExposicao !== null && ind.retornoSobreExposicao < c.retornoMinimoSobreExposicao)
    motivos.push(`Retorno sobre a exposição de ${fmt(ind.retornoSobreExposicao * 100)}% abaixo do mínimo de ${fmt(c.retornoMinimoSobreExposicao * 100)}%.`);
  const viavel = motivos.length === 0;
  return { viavel, motivos, classificacao: !viavel ? 'INVIAVEL' : pendentes.length ? 'VIAVEL_COM_PENDENCIAS' : 'VIAVEL', criteriosPendentes: pendentes };
}
