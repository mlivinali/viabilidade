import type { Estudo, FinanciamentoProducao, Investidor } from './tipos';
import { taxaMensal } from './indicadores';
import { lancar, zeros, type Vetor } from './vetor';

export interface ResultadoFinanciamento {
  mesQuitacao: number;
  liberado: Vetor;
  /** Amortizações (negativas). */
  amortizado: Vetor;
  /** Juros pagos (negativos). */
  juros: Vetor;
  /** Custos embutidos pagos (negativos). */
  custosEmbutidos: Vetor;
  saldoDevedor: Vetor;
  /** Primeiro mês com liberação (0 = nunca liberou). */
  mesPrimeiraLiberacao: number;
  /** Maior saldo devedor no horizonte. */
  saldoMaximo: number;
  naoQuitado: number;
}

interface Entradas {
  saldoOperacional: Vetor;
  obra: Vetor;
  /** Fração acumulada da obra executada em cada mês. */
  avancoObra: Vetor;
  /** Vendas líquidas acumuladas como fração do VGV à venda. */
  vendasAcumuladas: Vetor;
  mesInicioObra: number;
  mesQuitacao: number;
  /** Repasses recebidos por mês (para a amortização pelos repasses). */
  repasse?: Vetor;
}

export function calcularFinanciamento(f: FinanciamentoProducao | undefined, x: Entradas, H: number): ResultadoFinanciamento {
  const r: ResultadoFinanciamento = {
    mesQuitacao: x.mesQuitacao,
    liberado: zeros(H),
    amortizado: zeros(H),
    juros: zeros(H),
    custosEmbutidos: zeros(H),
    saldoDevedor: zeros(H),
    mesPrimeiraLiberacao: 0,
    saldoMaximo: 0,
    naoQuitado: 0,
  };
  if (!f) return r;
  const custoPct = f.custoEmbutidoPct ?? 0;
  let saldo = 0;

  if (f.modo === 'EXPOSICAO') {
    const inicio = f.mesInicio ?? x.mesInicioObra;
    for (let m = 1; m <= H; m++) {
      const juros = saldo * f.jurosAm;
      // fluxo do mês antes do banco: o déficit do mês é sacado; a sobra do mês amortiza a linha.
      // Déficits anteriores ao início da linha ficam com o capital próprio (a linha não refinancia o passado).
      const fluxoMes = x.saldoOperacional[m - 1] - juros;
      let saque = 0;
      let amort = 0;
      if (m === x.mesQuitacao) amort = saldo;
      else if (fluxoMes < 0 && m >= inicio && m < x.mesQuitacao)
        saque = Math.max(0, Math.min(-fluxoMes / (1 - custoPct), f.limite - saldo));
      else if (fluxoMes > 0 && saldo > 0) amort = Math.min(fluxoMes, saldo);
      const custo = saque * custoPct;
      saldo += saque - amort;
      r.juros[m - 1] = -juros;
      r.liberado[m - 1] = saque;
      r.amortizado[m - 1] = -amort;
      r.custosEmbutidos[m - 1] = -custo;
      r.saldoDevedor[m - 1] = saldo;
      if (saque > 0 && !r.mesPrimeiraLiberacao) r.mesPrimeiraLiberacao = m;
      r.saldoMaximo = Math.max(r.saldoMaximo, saldo);
    }
  } else {
    let executadoNaoLiberado = 0;
    let liberando = !f.travas;
    for (let m = 1; m <= H; m++) {
      const juros = saldo * f.jurosAm;
      let lib = 0;
      if (m < x.mesQuitacao) {
        executadoNaoLiberado += x.obra[m - 1];
        if (!liberando && f.travas)
          liberando = x.avancoObra[m - 1] >= f.travas.avancoObraMin - 1e-12 && x.vendasAcumuladas[m - 1] >= f.travas.vendasMin - 1e-12;
        if (liberando) {
          lib = executadoNaoLiberado * f.pctObra;
          executadoNaoLiberado = 0;
        }
      }
      saldo += lib;
      let amort = 0;
      if (m === x.mesQuitacao) {
        amort = saldo;
        saldo = 0;
      } else if (f.amortizacaoRepassePct && m < x.mesQuitacao && saldo > 0) {
        // Cada repasse recebido amortiza o saldo antes da quitação final.
        amort = Math.min(saldo, (x.repasse?.[m - 1] ?? 0) * f.amortizacaoRepassePct);
        saldo -= amort;
      }
      r.juros[m - 1] = -juros;
      r.liberado[m - 1] = lib;
      r.amortizado[m - 1] = -amort;
      r.custosEmbutidos[m - 1] = -lib * custoPct;
      r.saldoDevedor[m - 1] = saldo;
      if (lib > 0 && !r.mesPrimeiraLiberacao) r.mesPrimeiraLiberacao = m;
      r.saldoMaximo = Math.max(r.saldoMaximo, saldo);
    }
  }
  r.naoQuitado = saldo;
  return r;
}

export interface ResultadoInvestidores {
  aportes: Vetor;
  pagamentos: Vetor;
  juros: number;
  itens: { nome: string; capital: number; valorDevolucao: number; parcela: number; juros: number }[];
}

/**
 * Remuneração composta: cada aporte cresce à taxa mensal equivalente até o mês do primeiro pagamento.
 * O saldo nesse mês é devolvido em n parcelas iguais (anuidade antecipada à mesma taxa).
 */
export function calcularInvestidores(lista: Investidor[] | undefined, H: number): ResultadoInvestidores {
  const r: ResultadoInvestidores = { aportes: zeros(H), pagamentos: zeros(H), juros: 0, itens: [] };
  for (const inv of lista ?? []) {
    const d = taxaMensal(inv.remuneracaoAa);
    let capital = 0;
    let saldo = 0;
    for (const a of inv.aportes) {
      if (a.mes > inv.mesPrimeiroPagamento) throw new Error(`Investidor ${inv.nome}: aporte depois do início da devolução.`);
      lancar(r.aportes, a.mes, a.valor);
      capital += a.valor;
      saldo += a.valor * (1 + d) ** (inv.mesPrimeiroPagamento - a.mes);
    }
    const n = Math.max(1, inv.nParcelas);
    const parcela = d === 0 ? saldo / n : (saldo * d) / ((1 - (1 + d) ** -n) * (1 + d));
    for (let j = 0; j < n; j++) lancar(r.pagamentos, inv.mesPrimeiroPagamento + j, parcela);
    const juros = parcela * n - capital;
    r.juros += juros;
    r.itens.push({ nome: inv.nome, capital, valorDevolucao: saldo, parcela, juros });
  }
  return r;
}

export function mesQuitacaoPadrao(e: Estudo, mesFimObra: number, menorRepasse: number): number {
  const q = e.financiamento?.quitacaoMesesAposObra;
  return q !== undefined ? mesFimObra + q : menorRepasse;
}
