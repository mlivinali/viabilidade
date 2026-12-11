import type { Estudo, Inadimplencia, LinhaVenda, PlanoPagamento, Velocidade } from './tipos';
import { taxaMensal } from './indicadores';
import type { ResultadoMix } from './produto';
import { deMapa, lancar, soma, zeros, type Vetor } from './vetor';

export interface ComponentesRecebimento {
  sinal: Vetor;
  mensais: Vetor;
  trimestrais: Vetor;
  semestrais: Vetor;
  anuais: Vetor;
  baloes: Vetor;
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
  /** Receita recebida, já com a correção monetária. */
  receita: Vetor;
  /** Receita sem a correção monetária (base das comissões). */
  receitaBase: Vetor;
  /** Correção monetária recebida (tabela + saldo). */
  correcao: Vetor;
  /** Vendas do mês que geram comissão (no distrato completo: vendas brutas e revendas, sem estorno). */
  vendasComissionaveis: Vetor;
  /** Valor de tabela ainda não vendido ao fim de cada mês. */
  estoque: Vetor;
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
  /** Devoluções a clientes distratados (modelo COMPLETO), já incluídas em custoDistrato. */
  devolucoes: Vetor;
  /** Valor retido dos distratos (fica na receita). */
  retidoDistrato: number;
  /** Distratos informados sem venda anterior para abater. */
  distratoSemVenda: number;
  /** Revendas de unidades distratadas agendadas para depois do horizonte. */
  revendaForaHorizonte: number;
  perdaInadimplencia: number;
  /** Custo de carregar unidades prontas não vendidas. */
  custoEstoque: Vetor;
  estoque: Vetor;
  vendasComissionaveis: Vetor;
  /** Receita sem correção monetária. */
  receitaBase: Vetor;
  /** Correção do preço de tabela até a venda. */
  correcaoTabela: Vetor;
  /** Correção do saldo dos contratos entre a venda e o pagamento. */
  correcaoSaldo: Vetor;
  correcao: Vetor;
  /** Receita recebida no mês, já líquida de descontos e com a correção monetária. */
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

export interface OpcoesCoorte {
  /** Fatores de correção [tabela, total] de uma parcela da coorte k paga no mês `mes`. */
  fator?: (k: number, mes: number) => [number, number];
  correcaoTabela?: Vetor;
  correcaoSaldo?: Vetor;
  inadimplencia?: Inadimplencia;
  perda?: { valor: number };
}

/**
 * Fatores de correção monetária da receita, ou undefined quando a indexação da receita está desligada.
 * Tabela: do mês de início até a venda. Saldo: da venda até o pagamento (índice até o fim da obra; depois, pós-chaves).
 */
export function criarFatorReceita(e: Estudo, mesFimObra: number): OpcoesCoorte['fator'] {
  const ix = e.indexacao;
  const rc = ix?.receita;
  if (!ix?.ativa || !rc?.ativa) return undefined;
  const taxa = (id: string | undefined) => {
    if (!id) return 0;
    const i = ix.indices[id];
    if (!i) throw new Error(`Indexação: índice "${id}" não existe.`);
    return taxaMensal(i.taxaAa);
  };
  const pre = taxa(rc.indice);
  const pos = rc.posChaves ? (1 + taxa(rc.posChaves.indice)) * (1 + taxaMensal(rc.posChaves.jurosAa ?? 0)) - 1 : 0;
  const m0 = Math.max(1, Math.round(rc.mesInicio ?? 1));
  return (k, mes) => {
    const ft = rc.reajustarTabela ? (1 + pre) ** Math.max(0, Math.min(k, mesFimObra) - m0) : 1;
    const base = Math.max(k, m0);
    const saldo = (1 + pre) ** Math.max(0, Math.min(mes, mesFimObra) - base) * (1 + pos) ** Math.max(0, mes - Math.max(mesFimObra, base));
    return [ft, ft * saldo];
  };
}

/** Distribui o valor de uma coorte vendida no mês k segundo o plano de pagamento. */
export function distribuirCoorte(ctx: Contexto, valor: number, k: number, out: ComponentesRecebimento, ops?: OpcoesCoorte): void {
  const p = ctx.plano;
  const carencia = Math.max(0, Math.round(p.carenciaMeses ?? 0));
  const baloes = p.baloes ?? [];
  // Plano acima de 100%: componentes reescalados para fechar 100% (a ressalva PLANO_ACIMA_100 avisa).
  const alocadoPct =
    p.sinalPct + p.mensaisPct + (p.trimestraisPct ?? 0) + p.semestraisPct + p.anuaisPct + baloes.reduce((a, x) => a + x.pct, 0);
  const esc = alocadoPct > 1 ? 1 / alocadoPct : 1;
  const q = (pct: number) => valor * pct * esc;
  let alocado = 0;
  const emitir = (v: Vetor, mes: number, x: number) => {
    lancar(v, mes, x);
    if (ops?.fator) {
      const [ft, total] = ops.fator(k, mes);
      if (ops.correcaoTabela) lancar(ops.correcaoTabela, mes, x * (ft - 1));
      if (ops.correcaoSaldo) lancar(ops.correcaoSaldo, mes, x * (total - ft));
    }
  };
  const lanc = (v: Vetor, mes: number, x: number, parcela = true) => {
    const ina = parcela ? ops?.inadimplencia : undefined;
    if (ina && ina.pct > 0) {
      const atrasado = x * ina.pct;
      emitir(v, mes, x - atrasado);
      emitir(v, mes + Math.max(0, Math.round(ina.atrasoMeses)), atrasado * (1 - ina.perdaPct));
      if (ops?.perda) ops.perda.valor += atrasado * ina.perdaPct;
    } else emitir(v, mes, x);
    alocado += x;
  };

  lanc(out.sinal, k, q(p.sinalPct), false);

  const componentes = [
    [p.mensaisPct, 1, out.mensais, p.nParcelas?.mensais],
    [p.trimestraisPct ?? 0, 3, out.trimestrais, p.nParcelas?.trimestrais],
    [p.semestraisPct, 6, out.semestrais, p.nParcelas?.semestrais],
    [p.anuaisPct, 12, out.anuais, p.nParcelas?.anuais],
  ] as const;
  for (const [pct, periodo, destino, nFixo] of componentes) {
    if (pct === 0) continue;
    const v = q(pct);
    if (nFixo !== undefined) {
      // Número fixo de parcelas (valor por parcela = v / n original).
      const ini = periodo === 1 ? k + 1 + carencia : k - 1 + periodo + carencia;
      let n = Math.max(0, Math.round(nFixo));
      if (p.limite === 'FIM_OBRA') n = Math.max(0, Math.min(n, Math.floor((ctx.mesFimObra - ini) / periodo) + 1));
      const nOrig = Math.max(1, Math.round(nFixo));
      for (let j = 0; j < n; j++) lanc(destino, ini + j * periodo, v / nOrig);
    } else if (periodo === 1) {
      // Mensais até o fim da obra.
      const n = ctx.mesFimObra - k - carencia;
      for (let j = 1; j <= n; j++) lanc(destino, k + carencia + j, v / n);
    } else {
      const n = contarIntermediarias(ctx, k + carencia, periodo);
      for (let j = 1; j <= n; j++) lanc(destino, k + carencia + periodo * j, v / n);
    }
  }

  for (const b of baloes) if (b.mes >= k) lanc(out.baloes, b.mes, q(b.pct));

  // Repasse: o resto não alocado, no mês do repasse (nunca antes da venda), em n parcelas.
  const resto = valor - alocado;
  const nR = Math.max(1, Math.round(p.repasseParcelas ?? 1));
  const mR = Math.max(ctx.mesRepasse, k);
  for (let j = 0; j < nR; j++) emitir(out.repasse, mR + j, resto / nR);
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
  trimestrais: zeros(h),
  semestrais: zeros(h),
  anuais: zeros(h),
  baloes: zeros(h),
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

const CHAVES: (keyof ComponentesRecebimento)[] = ['sinal', 'mensais', 'trimestrais', 'semestrais', 'anuais', 'baloes', 'repasse'];

interface Coorte {
  k: number;
  valor: number;
  /** Fração da coorte ainda ativa. */
  vivo: number;
  comp: ComponentesRecebimento;
  ct: Vetor;
  cs: Vetor;
  eventos: { d: number; phi: number }[];
}

export function calcularVendas(e: Estudo, mix: ResultadoMix, mesFimObra: number, horizonte: number): ResultadoVendas {
  const v = e.vendas;
  const fator = criarFatorReceita(e, mesFimObra);
  const completo = v.distrato?.modelo === 'COMPLETO' ? v.distrato : undefined;
  const perda = { valor: 0 };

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
  const devolucoes = zeros(horizonte);
  const correcaoTabela = zeros(horizonte);
  const correcaoSaldo = zeros(horizonte);
  const vendasComissionaveis = zeros(horizonte);
  const estoque = zeros(horizonte);
  let retidoDistrato = 0;
  let distratoSemVenda = 0;
  let revendaForaHorizonte = 0;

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
    const ct = zeros(horizonte);
    const cs = zeros(horizonte);
    const liq = zeros(horizonte);
    const dist = zeros(horizonte);
    const comissionavel = zeros(horizonte);
    /** Valor de tabela vendido (líquido de distrato) em cada mês, para a fração vendida e o estoque. */
    const vendidoTabela = zeros(horizonte);
    const ops = (ctv: Vetor, csv: Vetor): OpcoesCoorte => ({ fator, correcaoTabela: ctv, correcaoSaldo: csv, inadimplencia: v.inadimplencia, perda });

    if (!completo) {
      for (let k = 1; k <= horizonte; k++) {
        const venda = (vendasPct[k - 1] - distratosPct[k - 1]) * vgvAVenda;
        liq[k - 1] = venda;
        comissionavel[k - 1] = venda;
        vendidoTabela[k - 1] = venda;
        dist[k - 1] = distratosPct[k - 1] * vgvAVenda;
        if (venda !== 0) distribuirCoorte(ctx, venda, k, comp, ops(ct, cs));
      }
    } else {
      const coortes: Coorte[] = [];
      const revenda = zeros(horizonte);
      const revendaTabela = zeros(horizonte);
      const todos = (c: Coorte) => [...CHAVES.map((key) => c.comp[key]), c.ct, c.cs];
      for (let k = 1; k <= horizonte; k++) {
        const venda = vendasPct[k - 1] * vgvAVenda + revenda[k - 1];
        liq[k - 1] += venda;
        comissionavel[k - 1] = venda;
        vendidoTabela[k - 1] += vendasPct[k - 1] * vgvAVenda + revendaTabela[k - 1];
        if (venda !== 0) {
          const c: Coorte = { k, valor: venda, vivo: 1, comp: componentesVazios(horizonte), ct: zeros(horizonte), cs: zeros(horizonte), eventos: [] };
          distribuirCoorte(ctx, venda, k, c.comp, ops(c.ct, c.cs));
          coortes.push(c);
        }
        const pedido = distratosPct[k - 1] * vgvAVenda;
        if (pedido <= 0) continue;
        const vivos = coortes.filter((c) => c.vivo > 1e-12);
        const base = vivos.reduce((a, c) => a + c.valor * c.vivo, 0);
        const d = Math.min(pedido, base);
        distratoSemVenda += pedido - d;
        if (d <= 0) continue;
        const fr = d / base;
        let pago = 0;
        for (const c of vivos) {
          const phi = c.vivo * fr;
          for (const vec of todos(c)) for (let m = 0; m < k; m++) pago += phi * vec[m];
          c.eventos.push({ d: k, phi });
          c.vivo -= phi;
        }
        dist[k - 1] = d;
        liq[k - 1] -= d;
        vendidoTabela[k - 1] -= d;
        let mesDev = completo.devolucao === 'HABITE_SE' ? Math.max(mesFimObra + 1, k + 1) : k + Math.max(1, Math.round(completo.devolucaoMeses ?? 6));
        if (completo.revenda) {
          const r = k + Math.max(1, Math.round(completo.revenda.mesesApos));
          mesDev = Math.min(mesDev, r + 1);
          if (r <= horizonte) {
            revenda[r - 1] += d * (1 - completo.revenda.descontoPct);
            revendaTabela[r - 1] += d;
          } else revendaForaHorizonte += d;
        }
        lancar(devolucoes, mesDev, pago * (1 - completo.retencaoPct));
        retidoDistrato += pago * completo.retencaoPct;
      }
      // Cada coorte recebe na proporção do que continua ativo em cada mês.
      for (const c of coortes) {
        const destinos = [...CHAVES.map((key) => comp[key]), ct, cs];
        todos(c).forEach((vec, j) => {
          for (let m = 0; m < horizonte; m++) {
            if (vec[m] === 0) continue;
            let ativo = 1;
            for (const ev of c.eventos) if (ev.d < m + 1) ativo -= ev.phi;
            destinos[j][m] += vec[m] * ativo;
          }
        });
      }
    }

    const receitaBase = zeros(horizonte).map(
      (_, m) => comp.sinal[m] + comp.mensais[m] + comp.trimestrais[m] + comp.semestrais[m] + comp.anuais[m] + comp.baloes[m] + comp.repasse[m],
    );
    const correcao = ct.map((x, m) => x + cs[m]);
    const receita = receitaBase.map((x, m) => x + correcao[m]);
    for (const key of CHAVES) comp[key].forEach((x, m) => (total[key][m] += x));
    let vendidoAcum = 0;
    const estoqueLinha = vendidoTabela.map((x) => Math.max(0, vgvAVenda - (vendidoAcum += x)));
    for (let m = 0; m < horizonte; m++) {
      vendasLiquidas[m] += liq[m];
      distratos[m] += dist[m];
      correcaoTabela[m] += ct[m];
      correcaoSaldo[m] += cs[m];
      vendasComissionaveis[m] += comissionavel[m];
      estoque[m] += estoqueLinha[m];
    }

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
      receitaBase,
      correcao,
      vendasComissionaveis: comissionavel,
      estoque: estoqueLinha,
      primeiroMesVendas,
      mesRepasse: ctx.mesRepasse,
      fracaoVendida: vgvAVenda > 0 ? soma(vendidoTabela) / vgvAVenda : 0,
    };
  });

  const vgvPadrao = linhas.reduce((a, l) => a + l.vgvAVenda, 0);
  const custoDistrato = distratos.map((d, i) => d * v.custoDistratoPct + devolucoes[i]);
  const receitaBase = zeros(horizonte).map(
    (_, i) => total.sinal[i] + total.mensais[i] + total.trimestrais[i] + total.semestrais[i] + total.anuais[i] + total.baloes[i] + total.repasse[i] + personalizadas[i],
  );
  const correcao = correcaoTabela.map((x, i) => x + correcaoSaldo[i]);
  const receita = receitaBase.map((x, i) => x + correcao[i]);
  const pctEstoque = v.estoquePosEntregaPctAm ?? 0;
  const custoEstoque = estoque.map((x, i) => (i + 1 > mesFimObra ? x * pctEstoque : 0));
  const vendidoTabelaTotal = linhas.reduce((a, l) => a + l.fracaoVendida * l.vgvAVenda, 0);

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
    devolucoes,
    retidoDistrato,
    distratoSemVenda,
    revendaForaHorizonte,
    perdaInadimplencia: perda.valor,
    custoEstoque,
    estoque,
    vendasComissionaveis,
    receitaBase,
    correcaoTabela,
    correcaoSaldo,
    correcao,
    receita,
    mesRepasse: linhas.length ? Math.min(...linhas.map((l) => l.mesRepasse)) : mesFimObra,
    fracaoVendida: vgvPadrao > 0 ? vendidoTabelaTotal / vgvPadrao : 0,
    unidadesSemDestino,
    unidadesExcedentes,
  };
}
