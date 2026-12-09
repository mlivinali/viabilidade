import type { Estudo, LinhaVenda, PlanoPagamento, Velocidade } from './tipos';
import type { ResultadoMix } from './produto';
import { deMapa, lancar, soma, zeros, type Vetor } from './vetor';

export interface ComponentesRecebimento {
  sinal: Vetor;
  mensais: Vetor;
  semestrais: Vetor;
  anuais: Vetor;
  repasse: Vetor;
}

export interface ResultadoLinha extends ComponentesRecebimento {
  id: string;
  nome: string;
  plano: PlanoPagamento;
  /** VGV de tabela das unidades da linha. */
  vgvTabela: number;
  /** Permuta por valor rateada nesta linha. */
  permutaRateada: number;
  desconto: number;
  /** Valor à venda da linha (tabela − permuta rateada − desconto). */
  vgvAVenda: number;
  vendasLiquidas: Vetor;
  distratos: Vetor;
  receita: Vetor;
  primeiroMesVendas: number;
  mesRepasse: number;
  fracaoVendida: number;
}

export interface ResultadoVendas extends ComponentesRecebimento {
  linhas: ResultadoLinha[];
  /** Soma do valor à venda das linhas (sem as personalizadas). */
  vgvPadrao: number;
  descontoLinhas: number;
  personalizadasBruto: number;
  personalizadasDesconto: number;
  personalizadas: Vetor;
  vendasLiquidas: Vetor;
  distratos: Vetor;
  custoDistrato: Vetor;
  /** Receita recebida no mês, já líquida de descontos. */
  receita: Vetor;
  /** Menor mês de repasse entre as linhas. */
  mesRepasse: number;
  /** Fração do VGV das linhas vendida (líquida de distrato) no horizonte. */
  fracaoVendida: number;
  /** Unidades que sobram sem destino (nem linha, nem permuta, nem personalizada), por tipologia. */
  unidadesSemDestino: Record<string, number>;
  /** Unidades alocadas além do disponível, por tipologia. */
  unidadesExcedentes: Record<string, number>;
}

interface Contexto {
  plano: PlanoPagamento;
  mesFimObra: number;
  primeiroMesVendas: number;
  mesRepasse: number;
}

/** Número de parcelas periódicas (semestrais, anuais) de uma coorte vendida no mês k. */
export function contarIntermediarias(ctx: Contexto, k: number, periodo: number): number {
  const prazo =
    ctx.plano.contagemIntermediarias === 'LEGADO_PLANILHA'
      ? ctx.mesFimObra - ctx.primeiroMesVendas - k // fórmula original da planilha (erro P12)
      : ctx.mesFimObra - k;
  return prazo >= periodo ? Math.floor(prazo / periodo) : 0;
}

/** Distribui o valor de uma coorte vendida no mês k segundo o plano de pagamento. */
export function distribuirCoorte(ctx: Contexto, valor: number, k: number, out: ComponentesRecebimento): void {
  const p = ctx.plano;
  let naoAlocado = valor * (1 - p.sinalPct - p.mensaisPct - p.semestraisPct - p.anuaisPct);

  lancar(out.sinal, k, valor * p.sinalPct);

  const nMensais = ctx.mesFimObra - k;
  if (nMensais >= 1 && p.mensaisPct !== 0) {
    for (let j = 1; j <= nMensais; j++) lancar(out.mensais, k + j, (valor * p.mensaisPct) / nMensais);
  } else naoAlocado += valor * p.mensaisPct;

  for (const [pct, periodo, destino] of [
    [p.semestraisPct, 6, out.semestrais],
    [p.anuaisPct, 12, out.anuais],
  ] as const) {
    if (pct === 0) continue;
    const n = contarIntermediarias(ctx, k, periodo);
    if (n >= 1) for (let j = 1; j <= n; j++) lancar(destino, k + periodo * j, (valor * pct) / n);
    else naoAlocado += valor * pct;
  }

  // Repasse: tudo o que não foi alocado, no mês do repasse (ou no mês da venda, se vendida depois).
  lancar(out.repasse, Math.max(ctx.mesRepasse, k), naoAlocado);
}

export function resolverPlano(e: Estudo, ref: PlanoPagamento | string): PlanoPagamento {
  if (typeof ref !== 'string') return ref;
  const p = e.catalogos?.planos?.[ref];
  if (!p) throw new Error(`Plano de pagamento "${ref}" não existe no catálogo.`);
  return p;
}

export function resolverVelocidade(e: Estudo, ref: Velocidade | string): Velocidade {
  if (typeof ref !== 'string') return ref;
  const v = e.catalogos?.velocidades?.[ref];
  if (!v) throw new Error(`Velocidade "${ref}" não existe no catálogo.`);
  return v;
}

const componentesVazios = (h: number): ComponentesRecebimento => ({
  sinal: zeros(h),
  mensais: zeros(h),
  semestrais: zeros(h),
  anuais: zeros(h),
  repasse: zeros(h),
});

/** Unidades de cada linha e valor de tabela, resolvendo a linha RESTANTE. */
function alocarUnidades(e: Estudo, mix: ResultadoMix) {
  const restantes: Record<string, number> = { ...mix.quantidadePorTipologia };
  const consumir = (id: string, q: number) => {
    if (restantes[id] === undefined) throw new Error(`Tipologia ${id} não existe no mix.`);
    restantes[id] -= q;
  };
  for (const [id, q] of Object.entries(mix.unidadesPermutadas)) consumir(id, q);
  for (const p of e.vendas.personalizadas) consumir(p.tipologiaId, p.quantidade);

  const linhasRestante = e.vendas.linhas.filter((l) => l.unidades === 'RESTANTE');
  if (linhasRestante.length > 1) throw new Error('Só uma linha de venda pode usar as unidades restantes.');

  const unidadesPorLinha = new Map<LinhaVenda, Record<string, number>>();
  for (const l of e.vendas.linhas) {
    if (l.unidades === 'RESTANTE') continue;
    const u: Record<string, number> = {};
    for (const x of l.unidades) {
      u[x.tipologiaId] = (u[x.tipologiaId] ?? 0) + x.quantidade;
      consumir(x.tipologiaId, x.quantidade);
    }
    unidadesPorLinha.set(l, u);
  }
  const unidadesExcedentes: Record<string, number> = {};
  for (const [id, q] of Object.entries(restantes)) if (q < 0) unidadesExcedentes[id] = -q;

  let unidadesSemDestino: Record<string, number> = {};
  if (linhasRestante.length === 1) {
    const u: Record<string, number> = {};
    for (const [id, q] of Object.entries(restantes)) if (q > 0) u[id] = q;
    unidadesPorLinha.set(linhasRestante[0], u);
  } else {
    for (const [id, q] of Object.entries(restantes)) if (q > 0) unidadesSemDestino[id] = q;
  }
  const tabela = (u: Record<string, number>) =>
    Object.entries(u).reduce((a, [id, q]) => a + q * mix.ticketPorTipologia[id], 0);
  return { unidadesPorLinha, tabela, unidadesSemDestino, unidadesExcedentes };
}

export function calcularVendas(e: Estudo, mix: ResultadoMix, mesFimObra: number, horizonte: number): ResultadoVendas {
  const v = e.vendas;

  // Personalizadas: unidades específicas vendidas com desconto e recebimento próprio (não absorvem permuta).
  let personalizadasBruto = 0;
  let personalizadasDesconto = 0;
  const personalizadas = zeros(horizonte);
  for (const p of v.personalizadas) {
    const ticket = mix.ticketPorTipologia[p.tipologiaId];
    if (ticket === undefined) throw new Error(`Venda personalizada: tipologia ${p.tipologiaId} não existe no mix.`);
    const bruto = ticket * p.quantidade;
    const liquido = bruto * (1 - p.desconto);
    personalizadasBruto += bruto;
    personalizadasDesconto += bruto - liquido;
    deMapa(p.recebimento, horizonte).forEach((f, i) => (personalizadas[i] += f * liquido));
  }

  const { unidadesPorLinha, tabela, unidadesSemDestino, unidadesExcedentes } = alocarUnidades(e, mix);
  const tabelaLinhas = v.linhas.map((l) => tabela(unidadesPorLinha.get(l) ?? {}));
  const totalTabelaLinhas = tabelaLinhas.reduce((a, b) => a + b, 0);

  const total = componentesVazios(horizonte);
  const vendasLiquidas = zeros(horizonte);
  const distratos = zeros(horizonte);
  const linhas: ResultadoLinha[] = v.linhas.map((l, i) => {
    const plano = resolverPlano(e, l.plano);
    const vel = resolverVelocidade(e, l.velocidade);
    const vgvTabela = tabelaLinhas[i];
    // A permuta definida por valor é rateada entre as linhas proporcionalmente ao valor de tabela.
    const permutaRateada = totalTabelaLinhas > 0 ? (mix.permutaPorValor * vgvTabela) / totalTabelaLinhas : 0;
    const desconto = (vgvTabela - permutaRateada) * l.desconto;
    const vgvAVenda = vgvTabela - permutaRateada - desconto;

    const vendasPct = deMapa(vel.vendasPct, horizonte);
    const distratosPct = deMapa(vel.distratosPct, horizonte);
    const primeiroMesVendas = vendasPct.findIndex((x) => x !== 0) + 1 || 1;
    const ctx: Contexto = { plano, mesFimObra, primeiroMesVendas, mesRepasse: mesFimObra + plano.repasseMesesAposObra };

    const comp = componentesVazios(horizonte);
    const liq = zeros(horizonte);
    const dist = zeros(horizonte);
    for (let k = 1; k <= horizonte; k++) {
      const venda = (vendasPct[k - 1] - distratosPct[k - 1]) * vgvAVenda;
      liq[k - 1] = venda;
      dist[k - 1] = distratosPct[k - 1] * vgvAVenda;
      if (venda !== 0) distribuirCoorte(ctx, venda, k, comp);
    }
    const receita = zeros(horizonte).map(
      (_, m) => comp.sinal[m] + comp.mensais[m] + comp.semestrais[m] + comp.anuais[m] + comp.repasse[m],
    );
    for (const key of Object.keys(total) as (keyof ComponentesRecebimento)[])
      comp[key].forEach((x, m) => (total[key][m] += x));
    liq.forEach((x, m) => (vendasLiquidas[m] += x));
    dist.forEach((x, m) => (distratos[m] += x));

    return {
      id: l.id,
      nome: l.nome,
      plano,
      vgvTabela,
      permutaRateada,
      desconto,
      vgvAVenda,
      ...comp,
      vendasLiquidas: liq,
      distratos: dist,
      receita,
      primeiroMesVendas,
      mesRepasse: ctx.mesRepasse,
      fracaoVendida: vgvAVenda > 0 ? soma(liq) / vgvAVenda : 0,
    };
  });

  const vgvPadrao = linhas.reduce((a, l) => a + l.vgvAVenda, 0);
  const custoDistrato = distratos.map((d) => d * v.custoDistratoPct);
  const receita = zeros(horizonte).map(
    (_, i) => total.sinal[i] + total.mensais[i] + total.semestrais[i] + total.anuais[i] + total.repasse[i] + personalizadas[i],
  );

  return {
    ...total,
    linhas,
    vgvPadrao,
    descontoLinhas: linhas.reduce((a, l) => a + l.desconto, 0),
    personalizadasBruto,
    personalizadasDesconto,
    personalizadas,
    vendasLiquidas,
    distratos,
    custoDistrato,
    receita,
    mesRepasse: linhas.length ? Math.min(...linhas.map((l) => l.mesRepasse)) : mesFimObra,
    fracaoVendida: vgvPadrao > 0 ? soma(vendasLiquidas) / vgvPadrao : 0,
    unidadesSemDestino,
    unidadesExcedentes,
  };
}
