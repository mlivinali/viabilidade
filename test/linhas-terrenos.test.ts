import { describe, expect, it } from 'vitest';
import v1 from './fixtures/planilha-exemplo.estudo-v1.json';
import v2 from './fixtures/planilha-exemplo.estudo.json';
import { calcular } from '../src/motor/calcular';
import type { Estudo, PlanoPagamento, Terreno } from '../src/motor/tipos';
import { soma } from '../src/motor/vetor';

const base = () => structuredClone(v2) as unknown as Estudo;
const plano = (e: Estudo) => e.vendas.linhas[0].plano as PlanoPagamento;

describe('migração de esquema', () => {
  it('estudo na versão 1 calcula igual ao migrado para a versão 2', () => {
    expect(calcular(v1).dre.lucroLiquido).toBeCloseTo(calcular(v2).dre.lucroLiquido, 6);
  });
  it('versão desconhecida é recusada', () => {
    expect(() => calcular({ ...v2, versaoEsquema: 99 })).toThrow(/Versão de esquema/);
  });
});

describe('várias linhas de venda e catálogos', () => {
  const comDuasLinhas = () => {
    const e = base();
    e.catalogos = {
      planos: {
        '30/70': { ...plano(e), sinalPct: 0.1, mensaisPct: 0.2, anuaisPct: 0, contagemIntermediarias: 'PRAZO_RESTANTE' },
        'a-vista': { sinalPct: 1, mensaisPct: 0, semestraisPct: 0, anuaisPct: 0, repasseMesesAposObra: 0, contagemIntermediarias: 'PRAZO_RESTANTE' },
      },
      velocidades: { 'vso-lancamento': { vendasPct: { 11: 0.5, 12: 0.5 }, distratosPct: {} } },
    };
    e.vendas.linhas.unshift({
      id: 'salas',
      nome: 'Salas à vista',
      unidades: [
        { tipologiaId: 'sala-01', quantidade: 1 },
        { tipologiaId: 'sala-02', quantidade: 1 },
        { tipologiaId: 'sala-03', quantidade: 1 },
      ],
      desconto: 0.05,
      plano: 'a-vista',
      velocidade: 'vso-lancamento',
    });
    e.vendas.linhas[1].plano = '30/70';
    return e;
  };

  it('a linha RESTANTE recebe o que sobra e o VGV total se conserva', () => {
    const r = calcular(comDuasLinhas());
    const [salas, resto] = r.vendas.linhas;
    expect(salas.vgvTabela).toBeCloseTo(2_106_000, 2); // (125 + 92 + 134) × 6.000
    expect(resto.vgvTabela).toBeCloseTo(40_895_000 - 8_120_000 - 2_106_000, 2);
    // permuta por valor (7% do VGV bruto) rateada pelo valor de tabela das linhas
    expect(salas.permutaRateada + resto.permutaRateada).toBeCloseTo(r.mix.permutaPorValor, 2);
    expect(salas.permutaRateada / salas.vgvTabela).toBeCloseTo(resto.permutaRateada / resto.vgvTabela, 12);
    // conservação: receita = VGV líquido − descontos (tudo vendido)
    expect(soma(r.fluxo.receita)).toBeCloseTo(r.mix.vgvLiquido - r.vendas.personalizadasDesconto - r.vendas.descontoLinhas, 2);
  });

  it('linha à vista recebe tudo no mês da venda', () => {
    const r = calcular(comDuasLinhas());
    const salas = r.vendas.linhas[0];
    expect(salas.sinal[10]).toBeCloseTo(salas.vgvAVenda * 0.5, 2);
    expect(soma(salas.repasse)).toBeCloseTo(0, 6);
  });

  it('plano inexistente no catálogo é erro claro', () => {
    const e = comDuasLinhas();
    e.vendas.linhas[0].plano = 'nao-existe';
    expect(() => calcular(e)).toThrow(/não existe no catálogo/);
  });

  it('unidades alocadas além do mix geram ressalva impeditiva', () => {
    const e = comDuasLinhas();
    e.vendas.linhas[0].unidades = [{ tipologiaId: 'sala-01', quantidade: 2 }];
    const r = calcular(e);
    expect(r.ressalvas.some((x) => x.codigo === 'UNIDADES_EXCEDENTES')).toBe(true);
    expect(r.conclusao.viavel).toBe(false);
  });

  it('sem linha RESTANTE, unidades que sobram geram observação', () => {
    const e = comDuasLinhas();
    e.vendas.linhas.pop();
    const r = calcular(e);
    expect(r.ressalvas.some((x) => x.codigo === 'UNIDADES_SEM_DESTINO')).toBe(true);
    expect(r.ressalvas.some((x) => x.codigo === 'PERMUTA_SEM_LINHA')).toBe(false);
  });
});

describe('terrenos e permutas', () => {
  const segundo = (e: Estudo, t: Partial<Terreno>): Terreno => ({ ...e.terrenos[0], id: 'terreno-2', nome: 'Lote vizinho', ...t });

  it('permuta por unidades retira as unidades da venda e reduz o VGV líquido pelo ticket', () => {
    const e = base();
    e.terrenos[0].permuta = { tipo: 'FISICA_UNIDADES', unidades: [{ tipologiaId: 'apto-2s', quantidade: 2 }] };
    const r = calcular(e);
    expect(r.mix.vgvPermuta).toBeCloseTo(2 * 1_652_000, 2);
    expect(r.mix.permutaPorValor).toBe(0);
    expect(r.vendas.linhas[0].vgvTabela).toBeCloseTo(40_895_000 - 8_120_000 - 2 * 1_652_000, 2);
    expect(soma(r.fluxo.receita)).toBeCloseTo(r.mix.vgvLiquido - r.vendas.personalizadasDesconto, 2);
  });

  it('permuta por área usa o preço médio por m² do mix', () => {
    const e = base();
    e.terrenos[0].permuta = { tipo: 'FISICA_AREA', areaPrivativa: 200 };
    const r = calcular(e);
    expect(r.mix.vgvPermuta).toBeCloseTo((200 * 40_895_000) / 4094, 2);
  });

  it('permuta financeira: o maior entre % e mínimo, paga na proporção do recebimento', () => {
    const e = base();
    e.terrenos[0].permuta = { tipo: 'FINANCEIRA', pct: 0.05, base: 'VGV_BRUTO', minimo: 3_000_000 };
    const r = calcular(e);
    expect(r.mix.vgvPermuta).toBe(0);
    const total = soma(r.fluxo.permutaFinanceira);
    expect(total).toBeCloseTo(3_000_000, 2); // 5% × 40,9 mi = 2,04 mi < mínimo
    const m = r.fluxo.receita.findIndex((x) => x > 0);
    expect(r.fluxo.permutaFinanceira[m] / r.fluxo.receita[m]).toBeCloseTo(total / soma(r.fluxo.receita), 12);
    expect(r.dre.terreno).toBeCloseTo(r.terreno.custoCaixa + total, 2);
    expect(r.fluxo.exposicaoTotalAcum[r.fluxo.meses - 1]).toBeCloseTo(r.dre.lucroLiquido, 2);
  });

  it('dois terrenos: custos somados, infra sobre a área total e cada um com seu cronograma', () => {
    const e = base();
    e.obra.infraM2Terreno = 100;
    e.terrenos.push(
      segundo(e, {
        area: 300,
        aquisicao: 'COMPRA',
        permuta: { tipo: 'NENHUMA' },
        pagamento: { mesEntrada: 2, valorEntrada: 100_000, nParcelas: 4, mesPrimeiraParcela: 3 },
      }),
    );
    const r = calcular(e);
    const t2 = r.terreno.itens[1];
    expect(t2.dinheiro).toBeCloseTo(300 * 1405, 2);
    expect(t2.fluxo[1]).toBeCloseTo(100_000, 2);
    expect(t2.fluxo[2]).toBeCloseTo((t2.custoCaixa - 100_000) / 4, 2);
    expect(r.obra.infra).toBeCloseTo(100 * (713.46 + 300), 6);
    expect(r.terreno.custoCaixa).toBeCloseTo(r.terreno.itens[0].custoCaixa + t2.custoCaixa, 2);
  });

  it('aquisição por permuta sem permuta definida é impeditiva', () => {
    const e = base();
    e.terrenos[0].permuta = { tipo: 'NENHUMA' };
    expect(calcular(e).ressalvas.some((x) => x.codigo === 'PERMUTA_INDEFINIDA')).toBe(true);
  });
});
