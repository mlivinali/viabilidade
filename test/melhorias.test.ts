/**
 * Recursos acrescentados no motor 0.7: correção monetária, critérios de conclusão, distrato completo,
 * inadimplência, estoque, amortização por repasses, encargos do terreno, tributação, faixas de referência,
 * estresse, pontos de equilíbrio, simulação, triagem, tabela de vendas e comparação.
 * Todos são opcionais: os testes de paridade (planilha e ÍCONE) continuam valendo sem alteração.
 */
import { describe, expect, it } from 'vitest';
import v2 from './fixtures/planilha-exemplo.estudo.json';
import { calcular } from '../src/motor/calcular';
import { compararEstudos, compararTributacao } from '../src/motor/comparar';
import { equilibrios, pontoDeEquilibrio } from '../src/motor/equilibrio';
import { aplicarEstresse, cenarios, reamostrar, tornado } from '../src/motor/estresse';
import { simular, sortearTriangular } from '../src/motor/simulacao';
import { tabelaVendas } from '../src/motor/tabela';
import { triagemTerreno } from '../src/motor/triagem';
import type { Estudo, PlanoPagamento } from '../src/motor/tipos';
import { criarFatorReceita, distribuirCoorte, type ComponentesRecebimento } from '../src/motor/vendas';
import { soma, zeros } from '../src/motor/vetor';

const base = () => structuredClone(v2) as unknown as Estudo;
const fecha = (e: Estudo) => {
  const r = calcular(e);
  expect(r.fluxo.exposicaoTotalAcum[r.fluxo.meses - 1]).toBeCloseTo(r.dre.lucroLiquido, 2);
  expect(r.ressalvas.find((x) => x.codigo === 'INVARIANTE_DRE_CAIXA')).toBeUndefined();
  return r;
};
/** Taxa anual equivalente a 1% ao mês, para conferir as contas à mão. */
const UM_PCT_AM = 1.01 ** 12 - 1;
const comps = (h: number): ComponentesRecebimento => ({ sinal: zeros(h), mensais: zeros(h), trimestrais: zeros(h), semestrais: zeros(h), anuais: zeros(h), baloes: zeros(h), repasse: zeros(h) });
const plano: PlanoPagamento = { sinalPct: 0.2, mensaisPct: 0.3, semestraisPct: 0, anuaisPct: 0, nParcelas: { mensais: 3 }, repasseMesesAposObra: 2, contagemIntermediarias: 'PRAZO_RESTANTE' };

describe('correção monetária da receita', () => {
  const estudo = (receita: NonNullable<Estudo['indexacao']>['receita']): Estudo => ({ ...base(), indexacao: { ativa: true, indices: { INCC: { nome: 'INCC', taxaAa: UM_PCT_AM }, IPCA: { nome: 'IPCA', taxaAa: 0 } }, receita } });
  const rodar = (receita: NonNullable<Estudo['indexacao']>['receita']) => {
    const out = comps(12);
    const ct = zeros(12);
    const cs = zeros(12);
    // venda de 1.000 no mês 2; obra termina no mês 6; repasse no mês 8
    distribuirCoorte({ plano, mesFimObra: 6, primeiroMesVendas: 2, mesRepasse: 8 }, 1000, 2, out, { fator: criarFatorReceita(estudo(receita), 6), correcaoTabela: ct, correcaoSaldo: cs });
    return { out, ct, cs };
  };

  it('saldo corrigido da venda até o pagamento, limitado ao fim da obra', () => {
    const { out, ct, cs } = rodar({ ativa: true, indice: 'INCC' });
    expect(out.sinal[1]).toBeCloseTo(200, 9); // valores base não mudam
    expect(soma(ct)).toBe(0);
    expect(cs[1]).toBeCloseTo(0, 9); // sinal pago na venda: sem correção
    expect(cs[2]).toBeCloseTo(100 * (1.01 ** 1 - 1), 9);
    expect(cs[3]).toBeCloseTo(100 * (1.01 ** 2 - 1), 9);
    expect(cs[4]).toBeCloseTo(100 * (1.01 ** 3 - 1), 9);
    // repasse de 500 no mês 8: corrigido só até o mês 6 (4 meses)
    expect(cs[7]).toBeCloseTo(500 * (1.01 ** 4 - 1), 9);
  });

  it('a correção só conta a partir do mês de início escolhido', () => {
    const { cs } = rodar({ ativa: true, indice: 'INCC', mesInicio: 4 });
    expect(cs[2]).toBeCloseTo(0, 9); // parcela do mês 3, antes do início
    expect(cs[4]).toBeCloseTo(100 * (1.01 ** 1 - 1), 9); // mês 5: um mês de correção
    expect(cs[7]).toBeCloseTo(500 * (1.01 ** 2 - 1), 9); // meses 4 a 6
  });

  it('depois das chaves vale o índice pós-chaves mais juros', () => {
    const { cs } = rodar({ ativa: true, indice: 'INCC', posChaves: { indice: 'IPCA', jurosAa: UM_PCT_AM } });
    expect(cs[7]).toBeCloseTo(500 * (1.01 ** 4 * 1.01 ** 2 - 1), 9);
  });

  it('reajuste da tabela corrige o preço entre o início e a venda', () => {
    const { ct, cs } = rodar({ ativa: true, indice: 'INCC', reajustarTabela: true });
    expect(ct[1]).toBeCloseTo(200 * 0.01, 9); // sinal sobre o preço um mês mais caro
    expect(ct[7]).toBeCloseTo(500 * 0.01, 9);
    expect(cs[7]).toBeCloseTo(500 * 1.01 * (1.01 ** 4 - 1), 9);
  });

  it('desligada, não muda nada; ligada, soma a correção à receita e fecha DRE com o caixa', () => {
    const r0 = calcular(base());
    expect(r0.indexacao.ativa).toBe(false);
    expect(r0.indexacao.receitaExtra).toBe(0);
    expect(soma(r0.fluxo.correcaoReceita)).toBe(0);
    const inativa = calcular({ ...base(), indexacao: { ativa: false, indices: { INCC: { nome: 'INCC', taxaAa: 0.07 } }, receita: { ativa: true, indice: 'INCC' } } });
    expect(inativa.dre.lucroLiquido).toBe(r0.dre.lucroLiquido);

    const r = fecha(estudo({ ativa: true, indice: 'INCC' }));
    expect(r.indexacao.ativa).toBe(true);
    expect(r.indexacao.receitaExtra).toBeGreaterThan(0);
    expect(r.indexacao.receitaExtra).toBeCloseTo(soma(r.fluxo.correcaoReceita), 6);
    expect(soma(r.fluxo.receita)).toBeCloseTo(soma(r0.fluxo.receita) + r.indexacao.receitaExtra, 4);
    expect(soma(r.vendas.receitaBase)).toBeCloseTo(soma(r0.fluxo.receita), 4);
    // comissão continua sobre o valor de contrato; imposto incide sobre a receita corrigida
    expect(soma(r.fluxo.comissao)).toBeCloseTo(soma(r0.fluxo.comissao), 4);
    expect(soma(r.fluxo.impostosLucro)).toBeCloseTo(soma(r0.fluxo.impostosLucro) + 0.04 * r.indexacao.receitaExtra, 4);
    expect(r.ressalvas.map((x) => x.codigo)).toContain('INDEXACAO_SO_RECEITA');
  });

  it('índice inexistente é erro explícito', () => {
    expect(() => calcular(estudo({ ativa: true, indice: 'IGPM' }))).toThrow(/IGPM/);
  });
});

describe('correção monetária da obra', () => {
  it('cada desembolso é corrigido desde o mês de início', () => {
    const r0 = calcular(base());
    const e: Estudo = { ...base(), indexacao: { ativa: true, indices: { INCC: { nome: 'INCC', taxaAa: UM_PCT_AM } }, obra: { ativa: true, indice: 'INCC', mesInicio: 10 } } };
    const r = fecha(e);
    r0.fluxo.obra.forEach((x, i) => {
      const g = 1.01 ** Math.max(0, i + 1 - 10);
      expect(r.fluxo.obra[i]).toBeCloseTo(x * g, 4);
      expect(r.fluxo.correcaoObra[i]).toBeCloseTo(x * (g - 1), 4);
    });
    expect(r.obra.custoTotal).toBeCloseTo(r0.obra.custoTotal, 6); // custo na data base não muda
    expect(r.indexacao.obraExtra).toBeCloseTo(soma(r.fluxo.obra) - soma(r0.fluxo.obra), 4);
    // taxa de administração e financiamento acompanham a obra corrigida
    expect(soma(r.fluxo.taxaAdm)).toBeCloseTo(0.03 * soma(r.fluxo.obra), 4);
    expect(r.indexacao.taxaAdmExtra).toBeCloseTo(0.03 * r.indexacao.obraExtra, 6);
    expect(r.indexacao.manutencaoExtra).toBeCloseTo(soma(r.fluxo.manutencao) - soma(r0.fluxo.manutencao), 4);
    expect(r.indexacao.efeitoLiquido).toBeLessThan(0);
  });

  it('TMA real com fluxo nominal gera observação, e o inverso também', () => {
    const cod = (e: Estudo) => calcular(e).ressalvas.map((x) => x.codigo);
    expect(cod({ ...base(), tmaBase: 'NOMINAL' })).toContain('TMA_BASE');
    expect(cod({ ...base(), tmaBase: 'REAL' })).not.toContain('TMA_BASE');
    const ix = { ativa: true, indices: { INCC: { nome: 'INCC', taxaAa: 0.07 } }, obra: { ativa: true, indice: 'INCC' } };
    expect(cod({ ...base(), tmaBase: 'REAL', indexacao: ix })).toContain('TMA_BASE');
    expect(cod({ ...base(), tmaBase: 'NOMINAL', indexacao: ix })).not.toContain('TMA_BASE');
  });
});

describe('conclusão e indicadores de retorno', () => {
  it('sem margem mínima e exposição aceitável, o estudo é viável com pendências', () => {
    const r = calcular(base());
    expect(r.conclusao.viavel).toBe(true);
    expect(r.conclusao.classificacao).toBe('VIAVEL_COM_PENDENCIAS');
    expect(r.conclusao.criteriosPendentes).toHaveLength(2);
  });

  it('com os critérios definidos e atendidos, é viável sem pendências', () => {
    const r = calcular({ ...base(), criterios: { margemMinima: 0.15, exposicaoMaximaAceitavel: 1_000_000 } });
    expect(r.conclusao.classificacao).toBe('VIAVEL');
  });

  it('o cenário de margem 9,9% deixa de ser viável quando a margem mínima é exigida', () => {
    const e = aplicarEstresse({ ...base(), criterios: { margemMinima: 0.15, exposicaoMaximaAceitavel: 5_000_000 } }, { preco: -0.05, custo: 0.1, velocidadeFator: 1.5 });
    const r = calcular(e);
    expect(r.dre.margemReceita).toBeCloseTo(0.099, 2);
    expect(r.conclusao.classificacao).toBe('INVIAVEL');
  });

  it('retorno sobre a exposição = lucro ÷ exposição máxima; TIR com várias trocas de sinal não é confiável', () => {
    const r = calcular(base());
    expect(r.indicadores.retornoSobreExposicao).toBeCloseTo(r.dre.lucroLiquido / -r.indicadores.exposicaoMaxima, 6);
    expect(r.indicadores.vplSobreExposicao).toBeCloseTo(r.indicadores.vpl / -r.indicadores.exposicaoMaxima, 6);
    expect(r.indicadores.trocasDeSinal).toBeGreaterThan(1);
    expect(r.indicadores.tirConfiavel).toBe(false);
  });

  it('retorno mínimo sobre a exposição reprova quando não atingido', () => {
    const r = calcular({ ...base(), criterios: { retornoMinimoSobreExposicao: 1e6 } });
    expect(r.conclusao.viavel).toBe(false);
    expect(r.conclusao.motivos.join(' ')).toMatch(/Retorno sobre a exposição/);
  });
});

describe('distrato completo', () => {
  const comDistrato = (revenda?: { mesesApos: number; descontoPct: number }, devolucao: 'HABITE_SE' | 'PRAZO' = 'HABITE_SE'): Estudo => {
    const e = base();
    e.vendas.personalizadas = [];
    e.vendas.linhas[0].velocidade = { vendasPct: { 11: 1 }, distratosPct: { 20: 0.1 } };
    e.vendas.distrato = { modelo: 'COMPLETO', retencaoPct: 0.5, devolucao, devolucaoMeses: 6, revenda };
    return e;
  };
  const semDistrato = () => {
    const e = comDistrato();
    e.vendas.linhas[0].velocidade = { vendasPct: { 11: 1 }, distratosPct: {} };
    return calcular(e);
  };

  it('quem distrata para de pagar, recebe de volta o pago menos a retenção, e a unidade é revendida', () => {
    const ref = semDistrato();
    const r = fecha(comDistrato({ mesesApos: 3, descontoPct: 0 }));
    const V = r.vendas.linhas[0].vgvAVenda;
    // pago pelos 10% distratados até o mês 20 = 10% do que a coorte inteira recebeu até lá
    const pago = 0.1 * soma(ref.fluxo.receita.slice(0, 20));
    expect(pago).toBeGreaterThan(0);
    expect(soma(r.vendas.devolucoes)).toBeCloseTo(0.5 * pago, 2);
    expect(r.vendas.retidoDistrato).toBeCloseTo(0.5 * pago, 2);
    // receita = tudo vendido (com a revenda) + o que os distratados pagaram
    expect(soma(r.fluxo.receita)).toBeCloseTo(V + pago, 2);
    expect(r.vendas.fracaoVendida).toBeCloseTo(1, 9);
    expect(r.vendas.distratos[19]).toBeCloseTo(0.1 * V, 4);
    expect(r.vendas.vendasLiquidas[22]).toBeCloseTo(0.1 * V, 4); // revenda no mês 23
    expect(r.dre.custoDistrato).toBeCloseTo(0.5 * pago, 2);
  });

  it('devolução: mês seguinte ao fim da obra (afetação), 180 dias, ou 30 dias depois da revenda', () => {
    const fimObra = calcular(base()).obra.mesFim;
    const mesDev = (e: Estudo) => calcular(e).vendas.devolucoes.findIndex((x) => x > 0) + 1;
    expect(mesDev(comDistrato(undefined, 'HABITE_SE'))).toBe(fimObra + 1);
    expect(mesDev(comDistrato(undefined, 'PRAZO'))).toBe(26);
    expect(mesDev(comDistrato({ mesesApos: 3, descontoPct: 0 }, 'HABITE_SE'))).toBe(24);
  });

  it('sem revenda, a unidade fica em estoque e gera custo depois da entrega', () => {
    const e = comDistrato();
    e.vendas.estoquePosEntregaPctAm = 0.002;
    const r = fecha(e);
    const V = r.vendas.linhas[0].vgvAVenda;
    expect(r.vendas.fracaoVendida).toBeCloseTo(0.9, 9);
    expect(r.vendas.estoque[r.fluxo.meses - 1]).toBeCloseTo(0.1 * V, 4);
    const mesesAposObra = r.fluxo.meses - r.obra.mesFim;
    expect(r.dre.custoEstoque).toBeCloseTo(0.002 * 0.1 * V * mesesAposObra, 2);
  });

  it('revenda com desconto reduz a receita pelo desconto', () => {
    const a = calcular(comDistrato({ mesesApos: 3, descontoPct: 0 }));
    const b = fecha(comDistrato({ mesesApos: 3, descontoPct: 0.1 }));
    const V = a.vendas.linhas[0].vgvAVenda;
    expect(soma(a.fluxo.receita) - soma(b.fluxo.receita)).toBeCloseTo(0.1 * 0.1 * V, 2);
  });

  it('distrato sem venda anterior é ressalva impeditiva', () => {
    const e = comDistrato();
    e.vendas.linhas[0].velocidade = { vendasPct: { 11: 1 }, distratosPct: { 5: 0.1 } };
    expect(calcular(e).ressalvas.map((x) => x.codigo)).toContain('DISTRATO_SEM_VENDA');
  });

  it('modelo SIMPLES explícito dá o mesmo resultado que o estudo sem o campo', () => {
    const e = base();
    e.vendas.distrato = { modelo: 'SIMPLES', retencaoPct: 0.5, devolucao: 'HABITE_SE' };
    expect(calcular(e).dre.lucroLiquido).toBe(calcular(base()).dre.lucroLiquido);
  });
});

describe('inadimplência', () => {
  it('parte das parcelas atrasa e uma fração do atrasado se perde; sinal e repasse não mudam', () => {
    const r0 = calcular(base());
    const e = base();
    e.vendas.inadimplencia = { pct: 0.1, atrasoMeses: 4, perdaPct: 0.25 };
    const r = fecha(e);
    const parcelas = soma(r0.vendas.mensais) + soma(r0.vendas.anuais) + soma(r0.vendas.semestrais);
    expect(r.vendas.perdaInadimplencia).toBeCloseTo(0.1 * 0.25 * parcelas, 2);
    expect(soma(r.fluxo.receita)).toBeCloseTo(soma(r0.fluxo.receita) - r.vendas.perdaInadimplencia, 2);
    expect(soma(r.vendas.sinal)).toBeCloseTo(soma(r0.vendas.sinal), 4);
    expect(soma(r.vendas.repasse)).toBeCloseTo(soma(r0.vendas.repasse), 4);
  });
});

describe('financiamento amortizado pelos repasses', () => {
  it('quita o saldo com os repasses e paga menos juros que a parcela única na mesma data', () => {
    const e = base();
    e.vendas.linhas[0].plano = { ...(e.vendas.linhas[0].plano as PlanoPagamento), repasseParcelas: 6 };
    const unica: Estudo = { ...structuredClone(e), financiamento: { pctObra: 0.28, jurosAm: 0.012, quitacaoMesesAposObra: 8 } };
    const amort: Estudo = { ...structuredClone(e), financiamento: { pctObra: 0.28, jurosAm: 0.012, amortizacaoRepassePct: 1 } };
    const a = fecha(unica);
    const b = fecha(amort);
    expect(b.financiamento.naoQuitado).toBeCloseTo(0, 6);
    expect(-soma(b.fluxo.financiamentoAmortizado)).toBeCloseTo(soma(b.fluxo.financiamentoLiberado), 2);
    expect(b.dre.jurosProducao).toBeLessThan(a.dre.jurosProducao);
    expect(b.fluxo.financiamentoAmortizado.filter((x) => x < 0).length).toBeGreaterThan(1);
  });
});

describe('terreno e obra: cronogramas próprios, contingência e manutenção parcelada', () => {
  it('encargos (IPTU) entram no custo com cronograma próprio; ITBI pode ter cronograma separado', () => {
    const r0 = calcular(base());
    const e = base();
    e.terrenos[0].encargos = [{ nome: 'IPTU', valor: 12000, mesInicio: 2, nParcelas: 12 }];
    e.terrenos[0].cronogramas = { itbi: { mesInicio: 7, nParcelas: 2 } };
    const r = fecha(e);
    const t = r.terreno.itens[0];
    expect(t.encargos).toBe(12000);
    expect(t.custoCaixa).toBeCloseTo(r0.terreno.itens[0].custoCaixa + 12000, 6);
    expect(soma(t.fluxo)).toBeCloseTo(t.custoCaixa, 6);
    expect(t.fluxo[1]).toBeCloseTo(1000, 6);
    expect(t.fluxo[6]).toBeCloseTo(1000 + t.itbiRegistro / 2, 6);
    expect(t.fluxo[0]).toBeCloseTo(0, 6); // no exemplo, o custo de caixa é só ITBI
  });

  it('contingência soma ao custo de obra; projetos com pagamento próprio saem da curva', () => {
    const r0 = calcular(base());
    const e = base();
    e.obra.contingenciaPct = 0.05;
    e.obra.projetosPagamento = { mesInicio: 3, nParcelas: 10 };
    const r = fecha(e);
    expect(r.obra.contingencia).toBeCloseTo(0.05 * r0.obra.custoTotal, 4);
    expect(r.obra.custoTotal).toBeCloseTo(1.05 * r0.obra.custoTotal, 4);
    expect(soma(r.obra.foraCurva)).toBeCloseTo(r.obra.projetos, 4);
    expect(r.obra.fluxo[2]).toBeCloseTo(r.obra.projetos / 10, 4);
    expect(soma(r.fluxo.obra)).toBeCloseTo(r.obra.custoTotal, 4);
  });

  it('manutenção em parcelas mantém o total', () => {
    const r0 = calcular(base());
    const e = base();
    e.obra.manutencaoParcelas = 60;
    const r = fecha(e);
    expect(soma(r.fluxo.manutencao)).toBeCloseTo(soma(r0.fluxo.manutencao), 4);
    expect(r.fluxo.manutencao.filter((x) => x > 0)).toHaveLength(60);
  });
});

describe('tributação e faixas de referência', () => {
  const cod = (e: Estudo) => calcular(e).ressalvas.filter((x) => /RET|REFORMA/.test(x.codigo)).map((x) => `${x.codigo}:${x.nivel}`);
  it('RET sem patrimônio de afetação é impeditivo', () => {
    expect(cod({ ...base(), tributacao: { regime: 'RET', patrimonioAfetacao: false } })).toEqual(['RET_SEM_AFETACAO:IMPEDITIVA']);
    expect(cod({ ...base(), tributacao: { regime: 'RET', patrimonioAfetacao: true } })).toEqual([]);
  });
  it('RET com alíquotas diferentes de 4% e opção a partir de 2029 geram observações', () => {
    const e: Estudo = { ...base(), tributacao: { regime: 'RET', patrimonioAfetacao: true, mesOpcaoRet: '2029-03' } };
    e.impostos = [{ nome: 'RET', aliquota: 0.06, grupo: 'RECEITA' }];
    expect(cod(e)).toEqual(['RET_ALIQUOTA:OBSERVACAO', 'REFORMA_REGIME_REGULAR:OBSERVACAO']);
  });
  it('comparação de alíquotas alternativas recalcula o estudo', () => {
    const [atual, alt] = compararTributacao(base(), [{ nome: 'Alternativa 6%', impostos: [{ nome: 'x', aliquota: 0.06, grupo: 'RECEITA' }] }]);
    const receita = soma(calcular(base()).fluxo.receita);
    expect(alt.impostos - atual.impostos).toBeCloseTo(0.02 * receita, 2);
    expect(alt.lucro).toBeLessThan(atual.lucro);
  });
  it('faixas de referência comparam os indicadores e avisam o que está fora', () => {
    const r = calcular({ ...base(), referencias: { nome: 'Teste', margemMin: 0.25, obraPctVgvMax: 0.9, terrenoPctVgvMax: 0.2 } });
    expect(r.referencias).toHaveLength(3);
    expect(r.referencias.find((x) => x.indicador.startsWith('Margem'))!.dentro).toBe(false);
    expect(r.referencias.find((x) => x.indicador.startsWith('Obra'))!.dentro).toBe(true);
    expect(r.ressalvas.filter((x) => x.codigo === 'FORA_FAIXA_REFERENCIA')).toHaveLength(1);
    expect(calcular(base()).referencias).toEqual([]);
  });
});

describe('estresse, cenários e tornado', () => {
  it('reamostrar preserva o total e o formato', () => {
    const p = reamostrar([1, 2, 3, 2], 6);
    expect(p).toHaveLength(6);
    expect(soma(p)).toBeCloseTo(1, 12);
    expect(reamostrar([1, 1], 4)).toEqual([0.25, 0.25, 0.25, 0.25]);
  });
  it('vendas mais lentas mantêm o total vendido e deslocam o calendário', () => {
    const r0 = calcular(base());
    const r = calcular(aplicarEstresse(base(), { velocidadeFator: 2 }));
    expect(soma(r.vendas.vendasLiquidas)).toBeCloseTo(soma(r0.vendas.vendasLiquidas), 2);
    const ultimo = (v: number[]) => v.reduce((u, x, i) => (x !== 0 ? i + 1 : u), 0);
    expect(ultimo(r.vendas.vendasLiquidas)).toBe(11 + (18 - 11) * 2);
  });
  it('atraso de obra alonga o prazo com o mesmo custo; o estudo original não é alterado', () => {
    const e = base();
    const r = calcular(aplicarEstresse(e, { atrasoObraMeses: 6 }));
    expect(r.obra.mesFim).toBe(calcular(e).obra.mesFim + 6);
    expect(r.obra.custoTotal).toBeCloseTo(calcular(e).obra.custoTotal, 6);
    expect(e.obra.prazoMeses).toBe(36);
  });
  it('cenários: o base é o próprio estudo, o pessimista é pior e o otimista é melhor', () => {
    const [pess, b, otim] = cenarios(base());
    expect(b.lucro).toBeCloseTo(calcular(base()).dre.lucroLiquido, 6);
    expect(pess.lucro).toBeLessThan(b.lucro);
    expect(otim.lucro).toBeGreaterThan(b.lucro);
  });
  it('tornado ordena as variáveis pelo efeito no lucro', () => {
    const t = tornado(base());
    for (let i = 1; i < t.length; i++) expect(t[i - 1].amplitudeLucro).toBeGreaterThanOrEqual(t[i].amplitudeLucro);
    expect(t[0].variavel).toMatch(/Preço|Custo/);
    for (const b of t) expect(b.favoravel.lucro).toBeGreaterThanOrEqual(b.desfavoravel.lucro - 0.01);
  });
});

describe('pontos de equilíbrio', () => {
  it('o preço mínimo encontrado leva a margem exatamente ao alvo', () => {
    const p = pontoDeEquilibrio(base(), 'PRECO', 'MARGEM', 0.15);
    expect(p.valor).not.toBeNull();
    expect(p.valor!).toBeLessThan(0);
    expect(calcular(aplicarEstresse(base(), { preco: p.valor! })).dre.margemReceita).toBeCloseTo(0.15, 5);
  });
  it('custo máximo e valor máximo do terreno fecham no alvo', () => {
    const c = pontoDeEquilibrio(base(), 'CUSTO', 'MARGEM', 0.15);
    expect(c.valor!).toBeGreaterThan(0);
    expect(calcular(aplicarEstresse(base(), { custo: c.valor! })).dre.margemReceita).toBeCloseTo(0.15, 5);
    const t = pontoDeEquilibrio(base(), 'TERRENO', 'MARGEM', 0.15);
    expect(t.valor!).toBeGreaterThan(1);
    expect(calcular(aplicarEstresse(base(), { terrenoFator: t.valor! })).dre.margemReceita).toBeCloseTo(0.15, 5);
  });
  it('alvo inatingível devolve null com leitura clara', () => {
    const p = pontoDeEquilibrio(base(), 'VELOCIDADE', 'MARGEM', 0.9);
    expect(p.valor).toBeNull();
    expect(p.leitura).toMatch(/Não há valor/);
  });
  it('resumo usa a margem mínima do estudo e devolve valores absolutos', () => {
    const q = equilibrios({ ...base(), criterios: { margemMinima: 0.15 } });
    const r = calcular(base());
    expect(q.metrica).toBe('MARGEM');
    expect(q.precoMedioM2Minimo!).toBeLessThan(r.mix.precoMedioM2);
    expect(q.custoM2EquivalenteMaximo!).toBeGreaterThan(r.obra.custoM2Equivalente);
    expect(q.terrenoMaximo!).toBeGreaterThan(r.terreno.custoCaixa + r.mix.vgvPermuta);
  });
});

describe('simulação, triagem, tabela e comparação', () => {
  it('distribuição triangular respeita os limites', () => {
    const t = { min: -1, moda: 0, max: 3 };
    expect(sortearTriangular(t, 0)).toBe(-1);
    expect(sortearTriangular(t, 1)).toBe(3);
    expect(sortearTriangular(t, 0.25)).toBeCloseTo(0, 12); // F(moda) = (moda−min)/(max−min) = 0,25
  });
  it('simulação é reproduzível pela semente e os percentis são ordenados', () => {
    const e = { ...base(), criterios: { margemMinima: 0.15 } };
    const a = simular(e, { rodadas: 60, semente: 7 });
    const b = simular(e, { rodadas: 60, semente: 7 });
    expect(a).toEqual(b);
    expect(a.lucro.p10).toBeLessThanOrEqual(a.lucro.p50);
    expect(a.lucro.p50).toBeLessThanOrEqual(a.lucro.p90);
    expect(a.probMargemAbaixoMinimo).toBeGreaterThanOrEqual(0);
    expect(a.probMargemAbaixoMinimo).toBeLessThanOrEqual(1);
    expect(simular(base(), { rodadas: 20 }).probMargemAbaixoMinimo).toBeNull();
  });
  it('triagem de terreno: conta estática do valor máximo', () => {
    const r = triagemTerreno({ areaTerreno: 1000, coeficienteAproveitamento: 4, fatorAreaConstruida: 1.25, eficiencia: 0.6, precoM2Privativo: 10000, custoM2Construido: 3000, despesasPctVgv: 0.2, margemAlvo: 0.18, valorPedido: 4_000_000 });
    expect(r.areaConstruida).toBe(5000);
    expect(r.areaPrivativa).toBe(3000);
    expect(r.vgv).toBe(30_000_000);
    expect(r.custoObra).toBe(15_000_000);
    expect(r.terrenoMaximo).toBeCloseTo(30e6 - 15e6 - 6e6 - 5.4e6, 6);
    expect(r.aprovado).toBe(false);
    expect(r.margemComValorPedido).toBeCloseTo(5 / 30, 9);
  });
  it('tabela de vendas: uma linha por unidade, ajustes na ordem da tipologia', () => {
    const e = base();
    e.tabelaVendas = { unidades: [{ tipologiaId: 'apto-2s', ajustePct: 0.05, nome: 'Cobertura' }, { tipologiaId: 'apto-2s', precoManual: 1_000_000 }] };
    const t = tabelaVendas(e);
    const r = calcular(e);
    expect(t.unidades).toHaveLength(r.mix.unidades);
    expect(t.vgvTabela).toBeCloseTo(r.mix.vgvBruto, 4);
    const ticket = 140 * 11800;
    expect(t.unidades[0].nome).toBe('Cobertura');
    expect(t.unidades[0].precoSugerido).toBeCloseTo(ticket * 1.05, 6);
    expect(t.unidades[1].precoSugerido).toBe(1_000_000);
    expect(t.diferenca).toBeCloseTo(ticket * 0.05 + (1_000_000 - ticket), 4);
  });
  it('comparação de estudos devolve uma linha por estudo', () => {
    const linhas = compararEstudos([{ nome: 'A', estudo: base() }, { nome: 'B', estudo: aplicarEstresse(base(), { preco: -0.1 }) }]);
    expect(linhas.map((x) => x.nome)).toEqual(['A', 'B']);
    expect(linhas[1].lucro).toBeLessThan(linhas[0].lucro);
  });
});
