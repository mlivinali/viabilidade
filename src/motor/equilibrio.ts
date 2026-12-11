import { calcular, type Resultado } from './calcular';
import { aplicarEstresse, type Estresse } from './estresse';
import type { Estudo } from './tipos';

export type Metrica = 'MARGEM' | 'VPL' | 'LUCRO';
export type VariavelEquilibrio = 'PRECO' | 'CUSTO' | 'TERRENO' | 'VELOCIDADE';

export interface PontoEquilibrio {
  variavel: VariavelEquilibrio;
  metrica: Metrica;
  alvo: number;
  /**
   * PRECO e CUSTO: variação fracionária sobre o estudo (−0,08 = 8% abaixo).
   * TERRENO e VELOCIDADE: fator multiplicativo (1,25 = terreno 25% mais caro; 2 = vendas duas vezes mais lentas).
   * null quando o alvo não é atingido dentro da faixa pesquisada.
   */
  valor: number | null;
  /** Leitura em linguagem direta. */
  leitura: string;
}

const medir = (r: Resultado, m: Metrica) => (m === 'MARGEM' ? r.dre.margemReceita : m === 'VPL' ? r.indicadores.vpl : r.dre.lucroLiquido);

const FAIXAS: Record<VariavelEquilibrio, { lo: number; hi: number; neutro: number; estresse: (x: number) => Estresse }> = {
  PRECO: { lo: -0.6, hi: 1, neutro: 0, estresse: (x) => ({ preco: x }) },
  CUSTO: { lo: -0.6, hi: 1.5, neutro: 0, estresse: (x) => ({ custo: x }) },
  TERRENO: { lo: 0, hi: 6, neutro: 1, estresse: (x) => ({ terrenoFator: x }) },
  VELOCIDADE: { lo: 0.5, hi: 6, neutro: 1, estresse: (x) => ({ velocidadeFator: x }) },
};

const pc = (x: number) => `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/**
 * Valor da variável que leva a métrica exatamente ao alvo, por bissecção (o motor é recalculado a cada passo).
 * Supõe que a métrica varia em um só sentido com a variável dentro da faixa.
 */
export function pontoDeEquilibrio(doc: Estudo | unknown, variavel: VariavelEquilibrio, metrica: Metrica, alvo: number): PontoEquilibrio {
  const fx = FAIXAS[variavel];
  const f = (x: number) => medir(calcular(aplicarEstresse(doc, fx.estresse(x))), metrica) - alvo;
  let a = fx.lo;
  let b = fx.hi;
  let fa = f(a);
  const fb = f(b);
  let valor: number | null = null;
  if (fa === 0) valor = a;
  else if (fb === 0) valor = b;
  else if (fa * fb < 0) {
    for (let i = 0; i < 60 && b - a > 1e-7; i++) {
      const m = (a + b) / 2;
      const fm = f(m);
      if (fa * fm <= 0) b = m;
      else {
        a = m;
        fa = fm;
      }
    }
    valor = (a + b) / 2;
  }
  const nomeAlvo = metrica === 'MARGEM' ? `margem de ${pc(alvo)}` : metrica === 'VPL' ? 'VPL igual ao alvo' : 'lucro igual ao alvo';
  let leitura: string;
  if (valor === null) leitura = `Não há valor na faixa pesquisada que leve a ${nomeAlvo}.`;
  else if (variavel === 'PRECO') leitura = `O preço pode ${valor < 0 ? `cair até ${pc(-valor)}` : `precisa subir ${pc(valor)}`} para ${nomeAlvo}.`;
  else if (variavel === 'CUSTO') leitura = `O custo de obra ${valor > 0 ? `pode subir até ${pc(valor)}` : `precisa cair ${pc(-valor)}`} para ${nomeAlvo}.`;
  else if (variavel === 'TERRENO') leitura = `O terreno ${valor >= 1 ? `pode custar até ${pc(valor - 1)} a mais` : `precisa custar ${pc(1 - valor)} a menos`} para ${nomeAlvo}.`;
  else leitura = `As vendas ${valor >= 1 ? `podem ser até ${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} vezes mais lentas` : 'precisam ser mais rápidas'} para ${nomeAlvo}.`;
  return { variavel, metrica, alvo, valor, leitura };
}

export interface Equilibrios {
  metrica: Metrica;
  alvo: number;
  pontos: PontoEquilibrio[];
  /** Preço médio por m² privativo mínimo. */
  precoMedioM2Minimo: number | null;
  /** Custo por m² equivalente máximo. */
  custoM2EquivalenteMaximo: number | null;
  /** Valor máximo do terreno: caixa + permutas, em R$. */
  terrenoMaximo: number | null;
}

/** Os quatro pontos de equilíbrio para um alvo (padrão: a margem mínima do estudo, ou VPL zero se não houver). */
export function equilibrios(doc: Estudo | unknown, alvo?: { metrica: Metrica; valor: number }): Equilibrios {
  const base = calcular(doc);
  const e = aplicarEstresse(doc, {});
  const a = alvo ?? (e.criterios?.margemMinima !== undefined ? { metrica: 'MARGEM' as const, valor: e.criterios.margemMinima } : { metrica: 'VPL' as const, valor: 0 });
  const pontos = (['PRECO', 'CUSTO', 'TERRENO', 'VELOCIDADE'] as const).map((v) => pontoDeEquilibrio(doc, v, a.metrica, a.valor));
  const [preco, custo, terreno] = pontos;
  let terrenoMaximo: number | null = null;
  if (terreno.valor !== null) {
    const r = calcular(aplicarEstresse(doc, { terrenoFator: terreno.valor }));
    terrenoMaximo = r.terreno.custoCaixa + r.mix.vgvPermuta + r.fluxo.permutaFinanceira.reduce((x, y) => x + y, 0);
  }
  return {
    metrica: a.metrica,
    alvo: a.valor,
    pontos,
    precoMedioM2Minimo: preco.valor === null ? null : base.mix.precoMedioM2 * (1 + preco.valor),
    custoM2EquivalenteMaximo: custo.valor === null ? null : base.obra.custoM2Equivalente * (1 + custo.valor),
    terrenoMaximo,
  };
}
