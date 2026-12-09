/**
 * Importa um estudo no formato de entrada do sistema EVE v3 (estado "S" da tela) para o nosso
 * esquema. Serve para os testes de paridade e para trazer estudos existentes.
 *
 * Regra: só converte o que foi conferido contra o resultado do sistema. Qualquer recurso ainda não
 * conferido gera erro explícito, em vez de uma conversão silenciosamente errada.
 */
import { VERSAO_ESQUEMA, type ComissaoExtra, type Estudo, type LinhaVenda, type MapaMensal, type PlanoPagamento, type Terreno, type Verba } from '../motor/tipos';

/* Formato de entrada: tipado de forma frouxa de propósito (é dado externo). */
type Qualquer = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const num = (x: unknown, padrao = 0): number => {
  if (x === '' || x === null || x === undefined) return padrao;
  const n = Number(x);
  if (!Number.isFinite(n)) throw new Error(`Valor numérico inválido: ${String(x)}`);
  return n;
};

function naoSuportado(o: string): never {
  throw new Error(`Importação EVE v3: ${o} ainda não é suportado (não conferido contra o sistema).`);
}

const somarEm = (m: MapaMensal, mes: number, v: number) => {
  m[mes] = (m[mes] ?? 0) + v;
};

function plano(p: Qualquer, repassePosObra: number): PlanoPagamento {
  if (p.ato?.on && num(p.ato.pct)) naoSuportado('plano com "ato"');
  if (p.amortizacao_on) naoSuportado('plano com amortização PRICE/SAC');
  if (p.comissao_on) naoSuportado('comissão definida no plano');
  if (p.repasse?.tipo && p.repasse.tipo !== 'CONVENCIONAL') naoSuportado(`repasse ${p.repasse.tipo}`);
  const bloco = (k: string) => {
    const b = p.parc?.[k];
    return b?.on ? { pct: num(b.pct), n: Math.round(num(b.parcelas)) } : { pct: 0, n: undefined };
  };
  const me = bloco('mensal'), tr = bloco('trimestral'), se = bloco('semestral'), an = bloco('anual');
  return {
    sinalPct: p.entrada?.on ? num(p.entrada.pct) : 0,
    mensaisPct: me.pct,
    trimestraisPct: tr.pct,
    semestraisPct: se.pct,
    anuaisPct: an.pct,
    nParcelas: { mensais: me.n, trimestrais: tr.n, semestrais: se.n, anuais: an.n },
    limite: p.limite === 'FIM_OBRA' ? 'FIM_OBRA' : 'LIVRE',
    carenciaMeses: p.carencia_on ? num(p.carencia_meses) : 0,
    baloes: p.baloes_on ? (p.baloes ?? []).map((b: Qualquer) => ({ mes: num(b.m), pct: num(b.pct) })) : [],
    repasseParcelas: Math.max(1, Math.round(num(p.repasse?.parcelas, 1))),
    repasseMesesAposObra: repassePosObra,
    contagemIntermediarias: 'PRAZO_RESTANTE',
  };
}

function terrenos(S: Qualquer): Terreno[] {
  const out: Terreno[] = [];
  (S.terrenos ?? []).forEach((t: Qualquer, it: number) =>
    (t.proprietarios ?? []).forEach((p: Qualquer, ip: number) => {
      for (const k of ['itbi_pag', 'iptu_pag', 'outorga_pag', 'comissao_pag', 'registro_pag'])
        if ((p[k] ?? []).length) naoSuportado(`cronograma próprio de pagamento do terreno (${k})`);
      if (p.compra?.pag?.length) naoSuportado('cronograma de compra do terreno');
      if (num(p.iptu)) naoSuportado('IPTU do terreno');
      if (num(p.comissao_pct)) naoSuportado('comissão do terreno');
      let permuta: Terreno['permuta'];
      if (p.aquisicao === 'PERMUTA_FISICA') {
        const pf = p.permuta_fisica ?? {};
        if (pf.modo !== 'MIX') naoSuportado(`permuta física no modo ${pf.modo}`);
        // No sistema, o índice da tipologia da permuta é contado a partir de 1.
        permuta = { tipo: 'FISICA_UNIDADES', unidades: [{ tipologiaId: `t${num(pf.tipologia) - 1}`, quantidade: num(pf.qtd) }] };
      } else naoSuportado(`aquisição ${p.aquisicao}`);
      out.push({
        id: `terreno-${it + 1}-${ip + 1}`,
        nome: `${t.nome} — ${p.nome}`,
        area: num(p.area),
        valorM2: num(p.valor_m2),
        valorM2Itbi: num(p.itbi_base_m2) || num(p.valor_m2),
        aliquotaItbiRegistro: num(p.itbi_pct) + num(p.registro_pct),
        outorga: num(p.outorga),
        comissaoTerrenoPct: 0,
        comissaoPermutaPct: 0,
        aquisicao: 'PERMUTA',
        valorDinheiroMista: 0,
        permuta,
        // Sem cronograma próprio, o sistema lança os encargos no mês 1.
        pagamento: { mesEntrada: 1, nParcelas: 0, mesPrimeiraParcela: 1 },
      });
    }),
  );
  return out;
}

function verbasObra(itens: Qualquer[] | undefined): Verba[] {
  return (itens ?? []).map((x: Qualquer) => {
    const valor = num(x.qnt, 1) * num(x.vunit);
    if (x.forma === 'PARCELAS') return { nome: x.item, valor, pagamento: { mesInicio: num(x.mes_inicio), nParcelas: num(x.parcelas, 1) } };
    if (x.forma && x.forma !== 'OBRA') naoSuportado(`item de obra na forma ${x.forma}`);
    return { nome: x.item, valor };
  });
}

export function importarEveV3(S: Qualquer, nome = 'Estudo importado do EVE v3'): Estudo {
  const v = S.vmi ?? {};
  if (v.fin_pct !== '' && num(v.fin_pct)) naoSuportado('financiamento à produção');
  const o = S.obra;
  if (o.inicio_modo !== 'LANCAMENTO') naoSuportado(`início de obra no modo ${o.inicio_modo}`);
  if (o.dist_modo !== 'LINEAR') naoSuportado(`distribuição de obra ${o.dist_modo}`);
  if (!(o.proj_itens ?? []).length || !(o.infra_itens ?? []).length)
    naoSuportado('projetos ou infraestrutura por m² (sem itens)');

  const tipologias = S.produto.tipologias as Qualquer[];
  const mix = tipologias
    .map((t, i) => ({ id: `t${i}`, nome: String(t.nome).trim(), quantidade: num(t.units), areaPrivativa: num(t.area), precoM2: num(t.preco_m2) }))
    .filter((t) => t.quantidade > 0);
  const areaPrivativa = mix.reduce((a, t) => a + t.quantidade * t.areaPrivativa, 0);

  const mesBase = (() => {
    // No sistema, o mês 1 do fluxo é o próprio mês-base; no nosso esquema, é o seguinte.
    const t = num(S.base.ano) * 12 + (num(S.base.mes) - 1) - 1;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  })();

  const linhas: LinhaVenda[] = [];
  (S.vendas as Qualquer[]).forEach((l, i) => {
    if (l.tipo !== 'PADRAO') naoSuportado(`linha de venda do tipo ${l.tipo}`);
    if (!num(l.quantidade)) return; // linha sem unidades (ex.: a da permuta): não gera venda
    const vendasPct: MapaMensal = {};
    const distratosPct: MapaMensal = {};
    for (const x of l.velocidade ?? []) {
      somarEm(vendasPct, num(x.m), num(x.merc));
      if (num(x.dist)) somarEm(distratosPct, num(x.m), num(x.dist));
    }
    linhas.push({
      id: `l${i}`,
      nome: String(l.nome).trim(),
      unidades: [{ tipologiaId: `t${num(l.tipologia)}`, quantidade: num(l.quantidade) }],
      desconto: num(l.desconto_pct),
      plano: plano(l.plano, num(l.repasse_pos_obra)),
      velocidade: { vendasPct, distratosPct },
    });
  });

  const mkt: MapaMensal = {};
  (S.cron?.mkt_meses ?? []).forEach((m: unknown, i: number) => somarEm(mkt, num(m), num(S.cron.mkt_dist[i])));

  const comissoesExtras: ComissaoExtra[] = (S.comissoes ?? []).map((c: Qualquer): ComissaoExtra => {
    if (c.forma === 'VSO' || c.forma === 'PARCIAL') return { nome: c.l, forma: c.forma, pct: num(c.pct) };
    if (c.forma === 'INTEGRAL') return { nome: c.l, forma: 'INTEGRAL', pct: num(c.pct), deslocamentoMeses: num(c.desloc) };
    if (c.forma === 'LIVRE') {
      const lanc: MapaMensal = {};
      for (const x of c.sched ?? []) somarEm(lanc, num(x.m), num(x.v));
      return { nome: c.l, forma: 'LIVRE', lancamentos: lanc };
    }
    return naoSuportado(`comissão na forma ${c.forma}`);
  });

  const inc = S.incorp;
  if (inc.forma !== 'MES_A_MES') naoSuportado(`taxa de incorporação na forma ${inc.forma}`);

  const investidores = (S.investidores ?? []).map((x: Qualquer) => {
    if ((x.aportes ?? []).length) naoSuportado('investidor com vários aportes');
    const b = x.plano?.baloes_on ? x.plano.baloes : [];
    if (b.length !== 1 || num(b[0].pct) !== 1) naoSuportado('investidor com plano de devolução diferente de balão único');
    return {
      nome: x.nome,
      aportes: [{ mes: num(x.mes_entrada), valor: num(x.capital) }],
      remuneracaoAa: num(x.rem_anual),
      mesPrimeiroPagamento: num(b[0].m),
      nParcelas: 1,
    };
  });

  const adm: MapaMensal = {};
  if (o.adm_forma === 'MANUAL') for (const x of o.adm_sched ?? []) somarEm(adm, num(x.m), num(x.v));
  else if (o.adm_forma) naoSuportado(`taxa de administração na forma ${o.adm_forma}`);

  const mesInicioObra = num(S.lancamento_mes) + num(o.inicio_meses);
  return {
    versaoEsquema: VERSAO_ESQUEMA,
    nome,
    mesBase,
    tmaAa: num(v.tma_anual),
    terrenos: terrenos(S),
    mix,
    obra: {
      mesInicio: mesInicioObra,
      prazoMeses: num(o.prazo),
      distribuicao: { tipo: 'LINEAR' },
      areas: [
        ...(o.comuns ?? []).map((c: Qualquer) => ({ nome: c.l, area: num(c.area), coeficiente: num(c.coef) })),
        { nome: 'Área privativa', area: areaPrivativa, coeficiente: 1 },
      ],
      areaPrivativa,
      custoM2Equivalente: num(o.custo_m2_equiv),
      projetosM2AreaTotal: 0,
      infraM2Terreno: 0,
      verbas: [...verbasObra(o.proj_itens), ...verbasObra(o.infra_itens), ...verbasObra(o.compl)],
      manutencaoPctObra: num(o.manutencao_pct),
      manutencaoMesesAposFim: 0,
      manutencaoMes: o.manutencao_mes ? num(o.manutencao_mes) : undefined,
      taxaAdmPctObra: num(o.taxa_adm_pct),
      taxaAdmManual: o.adm_forma === 'MANUAL' ? adm : undefined,
    },
    vendas: { linhas, personalizadas: [], custoDistratoPct: 0 },
    despesas: {
      marketingPct: num(v.marketing_pct),
      marketingBase: 'VGV_LIQUIDO',
      marketingDistribuicao: mkt,
      comissaoPct: 0,
      comissoesExtras,
      taxaIncorporacao: {
        pct: num(inc.taxa_pct),
        base: 'VGV_LIQUIDO',
        mesInicio: num(inc.mes_inicio),
        mesFim: num(inc.mes_final),
        forma: 'VERBAS',
        verbas: (inc.sched ?? []).map((x: Qualquer) => ({ nome: x.l, valor: num(x.v), mesInicio: num(x.m), nParcelas: num(x.parcelas, 1) })),
      },
    },
    impostos: (S.impostos?.linhas ?? []).map((x: Qualquer) => ({ nome: x.l, aliquota: num(x.pct), grupo: x.grupo === 'LUCRO' ? 'LUCRO' : 'RECEITA' })),
    investidores,
  };
}
