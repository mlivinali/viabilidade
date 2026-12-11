import type { Estudo, Terreno } from './tipos';
import { taxaMensal } from './indicadores';
import { deMapa, lancar, zeros, type Vetor } from './vetor';

// ---------------------------------------------------------------- mix e VGV

export interface ResultadoMix {
  unidades: number;
  areaPrivativa: number;
  vgvBruto: number;
  /** Permuta física total (unidades + valor). */
  vgvPermuta: number;
  /** Parte da permuta física definida por valor (% do VGV ou área), rateada entre as linhas de venda. */
  permutaPorValor: number;
  /** Parte da permuta física definida por unidades específicas. */
  permutaPorUnidades: number;
  /** Unidades entregues em permuta, por tipologia. */
  unidadesPermutadas: Record<string, number>;
  vgvLiquido: number;
  precoMedioM2: number;
  ticketPorTipologia: Record<string, number>;
  quantidadePorTipologia: Record<string, number>;
  /** Valor da permuta física de cada terreno. */
  permutaPorTerreno: Record<string, number>;
}

export function calcularMix(e: Estudo): ResultadoMix {
  let unidades = 0;
  let areaPrivativa = 0;
  let vgvBruto = 0;
  const ticketPorTipologia: Record<string, number> = {};
  const quantidadePorTipologia: Record<string, number> = {};
  for (const t of e.mix) {
    if (ticketPorTipologia[t.id] !== undefined) throw new Error(`Mix: tipologia ${t.id} repetida.`);
    const ticket = t.areaPrivativa * t.precoM2;
    ticketPorTipologia[t.id] = ticket;
    quantidadePorTipologia[t.id] = t.quantidade;
    unidades += t.quantidade;
    areaPrivativa += t.quantidade * t.areaPrivativa;
    vgvBruto += t.quantidade * ticket;
  }
  const precoMedioM2 = areaPrivativa > 0 ? vgvBruto / areaPrivativa : 0;

  let permutaPorValor = 0;
  let permutaPorUnidades = 0;
  const unidadesPermutadas: Record<string, number> = {};
  const permutaPorTerreno: Record<string, number> = {};
  for (const t of e.terrenos) {
    const p = t.permuta;
    let valor = 0;
    if (t.aquisicao !== 'COMPRA') {
      if (p.tipo === 'FISICA_PCT_VGV') {
        valor = p.pct * vgvBruto;
        permutaPorValor += valor;
      } else if (p.tipo === 'FISICA_AREA') {
        valor = p.areaPrivativa * precoMedioM2;
        permutaPorValor += valor;
      } else if (p.tipo === 'FISICA_UNIDADES') {
        for (const u of p.unidades) {
          const ticket = ticketPorTipologia[u.tipologiaId];
          if (ticket === undefined) throw new Error(`Permuta do terreno ${t.nome}: tipologia ${u.tipologiaId} não existe no mix.`);
          unidadesPermutadas[u.tipologiaId] = (unidadesPermutadas[u.tipologiaId] ?? 0) + u.quantidade;
          valor += u.quantidade * ticket;
        }
        permutaPorUnidades += valor;
      }
    }
    permutaPorTerreno[t.id] = valor;
  }
  const vgvPermuta = permutaPorValor + permutaPorUnidades;
  return {
    unidades,
    areaPrivativa,
    vgvBruto,
    vgvPermuta,
    permutaPorValor,
    permutaPorUnidades,
    unidadesPermutadas,
    vgvLiquido: vgvBruto - vgvPermuta,
    precoMedioM2,
    ticketPorTipologia,
    quantidadePorTipologia,
    permutaPorTerreno,
  };
}

// ---------------------------------------------------------------- terreno

export interface ResultadoTerrenoItem {
  id: string;
  nome: string;
  valorComercial: number;
  itbiRegistro: number;
  outorga: number;
  comissaoTerreno: number;
  comissaoPermuta: number;
  /** Encargos adicionais com cronograma próprio (IPTU, registro, taxas). */
  encargos: number;
  dinheiro: number;
  /** Custo pago no cronograma do terreno (não inclui permuta física nem financeira). */
  custoCaixa: number;
  fluxo: Vetor;
}

export interface ResultadoTerreno {
  itens: ResultadoTerrenoItem[];
  area: number;
  custoCaixa: number;
  /** Cronograma do terreno somado (sem a permuta financeira, que depende das vendas). */
  fluxo: Vetor;
}

/** Valor da permuta financeira de um terreno: maior entre % da base e o mínimo. */
export function valorPermutaFinanceira(t: Terreno, mix: ResultadoMix): number {
  const p = t.permuta;
  if (t.aquisicao === 'COMPRA' || p.tipo !== 'FINANCEIRA') return 0;
  const base = p.base === 'VGV_BRUTO' ? mix.vgvBruto : mix.vgvLiquido;
  return Math.max(p.pct * base, p.minimo);
}

export function calcularTerrenos(e: Estudo, mix: ResultadoMix, horizonte: number): ResultadoTerreno {
  if (e.terrenos.length === 0) throw new Error('Estudo sem terreno.');
  const itens = e.terrenos.map((t): ResultadoTerrenoItem => {
    const valorComercial = t.area * t.valorM2;
    const itbiRegistro = t.area * t.valorM2Itbi * t.aliquotaItbiRegistro;
    const comissaoTerreno = valorComercial * t.comissaoTerrenoPct;
    const valorPermutado = (mix.permutaPorTerreno[t.id] ?? 0) + valorPermutaFinanceira(t, mix);
    const comissaoPermuta = t.aquisicao === 'COMPRA' ? 0 : valorPermutado * t.comissaoPermutaPct;
    const dinheiro =
      t.aquisicao === 'COMPRA' ? valorComercial : t.aquisicao === 'MISTA' ? t.valorDinheiroMista : 0;
    const encargos = (t.encargos ?? []).reduce((a, x) => a + x.valor, 0);
    const custoCaixa = dinheiro + itbiRegistro + t.outorga + comissaoTerreno + comissaoPermuta + encargos;

    const fluxo = zeros(horizonte);
    // Itens com cronograma próprio saem do pagamento principal.
    const parcelar = (valor: number, c: { mesInicio: number; nParcelas: number }) => {
      const n = Math.max(1, Math.round(c.nParcelas));
      for (let i = 0; i < n; i++) lancar(fluxo, c.mesInicio + i, valor / n);
    };
    let foraDoPrincipal = encargos;
    for (const x of t.encargos ?? []) parcelar(x.valor, x);
    const cr = t.cronogramas ?? {};
    if (cr.itbi) (parcelar(itbiRegistro, cr.itbi), (foraDoPrincipal += itbiRegistro));
    if (cr.outorga) (parcelar(t.outorga, cr.outorga), (foraDoPrincipal += t.outorga));
    if (cr.comissao) (parcelar(comissaoTerreno + comissaoPermuta, cr.comissao), (foraDoPrincipal += comissaoTerreno + comissaoPermuta));
    const principal = custoCaixa - foraDoPrincipal;
    const p = t.pagamento;
    const entrada = Math.min(p.valorEntrada ?? principal, principal);
    const saldo = principal - entrada;
    lancar(fluxo, p.mesEntrada, entrada);
    if (saldo > 0) {
      if (p.nParcelas < 1) throw new Error(`Terreno ${t.nome}: saldo a parcelar sem número de parcelas.`);
      for (let i = 0; i < p.nParcelas; i++) lancar(fluxo, p.mesPrimeiraParcela + i, saldo / p.nParcelas);
    }
    return { id: t.id, nome: t.nome, valorComercial, itbiRegistro, outorga: t.outorga, comissaoTerreno, comissaoPermuta, encargos, dinheiro, custoCaixa, fluxo };
  });
  const fluxo = zeros(horizonte);
  for (const i of itens) i.fluxo.forEach((x, k) => (fluxo[k] += x));
  return {
    itens,
    area: e.terrenos.reduce((a, t) => a + t.area, 0),
    custoCaixa: itens.reduce((a, i) => a + i.custoCaixa, 0),
    fluxo,
  };
}

// ---------------------------------------------------------------- obra

export interface ResultadoObra {
  areaTotal: number;
  areaEquivalente: number;
  custoBase: number;
  projetos: number;
  infra: number;
  verbas: number;
  contingencia: number;
  /** Custo total em moeda da data base (sem correção monetária). */
  custoTotal: number;
  /** Correção monetária da obra por mês (já incluída em `fluxo`). */
  correcao: Vetor;
  /** Correção monetária da manutenção (já incluída em `manutencao`). */
  correcaoManutencao: number;
  custoM2Equivalente: number;
  custoM2Privativo: number;
  custoM2PrivativoComAdm: number;
  eficienciaLote: number;
  eficienciaProduto: number;
  mesFim: number;
  /** Fração da curva de obra por mês (soma 1). */
  distribuicao: Vetor;
  /** Desembolso total da obra (curva + verbas fora da curva). */
  fluxo: Vetor;
  fluxoCurva: Vetor;
  foraCurva: Vetor;
  taxaAdm: Vetor;
  manutencao: Vetor;
}

/** Fração acumulada da curva S no ponto x ∈ [0,1]. */
export const curvaS = (x: number, a: number): number =>
  x <= 0 ? 0 : x >= 1 ? 1 : x ** a / (x ** a + (1 - x) ** a);

export function pesosObra(prazo: number, d: Estudo['obra']['distribuicao']): number[] {
  if (prazo < 1) throw new Error('Obra: prazo deve ser de pelo menos 1 mês.');
  if (d.tipo === 'LINEAR') return new Array(prazo).fill(1 / prazo);
  if (d.tipo === 'CURVA_S')
    return Array.from({ length: prazo }, (_, i) => curvaS((i + 1) / prazo, d.expoente) - curvaS(i / prazo, d.expoente));
  if (d.pesos.length !== prazo) throw new Error(`Obra: distribuição manual tem ${d.pesos.length} pesos para ${prazo} meses.`);
  const total = d.pesos.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new Error('Obra: distribuição manual sem pesos positivos.');
  return d.pesos.map((p) => p / total);
}

export function calcularObra(e: Estudo, horizonte: number): ResultadoObra {
  const o = e.obra;
  const areaTotal = o.areas.reduce((a, x) => a + x.area, 0);
  const areaEquivalente = o.areas.reduce((a, x) => a + x.area * x.coeficiente, 0);
  const custoBase = o.custoM2Equivalente * areaEquivalente;
  const projetos = o.projetosM2AreaTotal * areaTotal;
  const infra = o.infraM2Terreno * e.terrenos.reduce((a, t) => a + t.area, 0);
  const verbas = o.verbas.reduce((a, v) => a + v.valor, 0);
  const contingencia = (o.contingenciaPct ?? 0) * (custoBase + projetos + infra + verbas);
  const custoTotal = custoBase + projetos + infra + verbas + contingencia;
  const mesFim = o.mesInicio + o.prazoMeses - 1;

  const distribuicao = zeros(horizonte);
  pesosObra(o.prazoMeses, o.distribuicao).forEach((p, i) => lancar(distribuicao, o.mesInicio + i, p));
  // Itens com pagamento próprio ficam fora da curva; o resto segue a distribuição da obra.
  const foraCurva = zeros(horizonte);
  let valorForaCurva = 0;
  const parcelar = (valor: number, c: { mesInicio: number; nParcelas: number }) => {
    const n = Math.max(1, Math.round(c.nParcelas));
    for (let j = 0; j < n; j++) lancar(foraCurva, c.mesInicio + j, valor / n);
    valorForaCurva += valor;
  };
  for (const v of o.verbas) if (v.pagamento) parcelar(v.valor, v.pagamento);
  if (o.projetosPagamento) parcelar(projetos, o.projetosPagamento);
  if (o.infraPagamento) parcelar(infra, o.infraPagamento);
  const valorCurva = custoTotal - valorForaCurva;
  const fluxoCurva = distribuicao.map((p) => p * valorCurva);
  const fluxoBase = fluxoCurva.map((x, i) => x + foraCurva[i]);

  // Correção monetária da obra: cada desembolso é corrigido desde o mês de início da indexação.
  const ix = e.indexacao;
  let g = (_mes: number) => 1;
  if (ix?.ativa && ix.obra?.ativa) {
    const ind = ix.indices[ix.obra.indice];
    if (!ind) throw new Error(`Indexação: índice "${ix.obra.indice}" não existe.`);
    const am = taxaMensal(ind.taxaAa);
    const m0 = Math.max(1, Math.round(ix.obra.mesInicio ?? 1));
    g = (mes) => (1 + am) ** Math.max(0, mes - m0);
  }
  const correcao = fluxoBase.map((x, i) => x * (g(i + 1) - 1));
  const fluxo = fluxoBase.map((x, i) => x + correcao[i]);
  const taxaAdm = o.taxaAdmManual ? deMapa(o.taxaAdmManual, horizonte) : fluxo.map((x) => x * o.taxaAdmPctObra);
  const manutencao = zeros(horizonte);
  const nManut = Math.max(1, Math.round(o.manutencaoParcelas ?? 1));
  const mesManut = o.manutencaoMes ?? mesFim + o.manutencaoMesesAposFim;
  let correcaoManutencao = 0;
  for (let j = 0; j < nManut; j++) {
    const parcela = (o.manutencaoPctObra * custoTotal) / nManut;
    lancar(manutencao, mesManut + j, parcela * g(mesManut + j));
    correcaoManutencao += parcela * (g(mesManut + j) - 1);
  }

  return {
    areaTotal,
    areaEquivalente,
    custoBase,
    projetos,
    infra,
    verbas,
    contingencia,
    custoTotal,
    correcao,
    correcaoManutencao,
    custoM2Equivalente: areaEquivalente > 0 ? custoTotal / areaEquivalente : 0,
    custoM2Privativo: o.areaPrivativa > 0 ? custoTotal / o.areaPrivativa : 0,
    custoM2PrivativoComAdm: o.areaPrivativa > 0 ? (custoTotal * (1 + o.taxaAdmPctObra)) / o.areaPrivativa : 0,
    eficienciaLote: areaTotal > 0 ? o.areaPrivativa / areaTotal : 0,
    eficienciaProduto: areaEquivalente > 0 ? o.areaPrivativa / areaEquivalente : 0,
    mesFim,
    distribuicao,
    fluxo,
    fluxoCurva,
    foraCurva,
    taxaAdm,
    manutencao,
  };
}
