import { VERSAO_ESQUEMA, type Estudo, type PlanoPagamento, type VendaPersonalizada } from './tipos';

/** Esquema 1: um terreno, permuta só por % do VGV, uma única velocidade e um único plano. */
interface EstudoV1 extends Omit<Estudo, 'versaoEsquema' | 'terrenos' | 'vendas' | 'catalogos'> {
  versaoEsquema: 1;
  terreno: Omit<Estudo['terrenos'][number], 'id' | 'nome' | 'permuta'> & { permutaPctVgv: number };
  vendas: {
    vendasPct: Record<number, number>;
    distratosPct: Record<number, number>;
    plano: PlanoPagamento;
    personalizadas: VendaPersonalizada[];
    custoDistratoPct: number;
  };
}

function v1paraV2(e: EstudoV1): Estudo {
  const { terreno, vendas, ...resto } = e;
  const { permutaPctVgv, ...t } = terreno;
  return {
    ...resto,
    versaoEsquema: 2,
    terrenos: [
      {
        id: 'terreno-1',
        nome: 'Terreno',
        ...t,
        permuta: t.aquisicao === 'COMPRA' || !permutaPctVgv ? { tipo: 'NENHUMA' } : { tipo: 'FISICA_PCT_VGV', pct: permutaPctVgv },
      },
    ],
    vendas: {
      linhas: [
        {
          id: 'padrao',
          nome: 'Vendas padrão',
          unidades: 'RESTANTE',
          desconto: 0,
          plano: vendas.plano,
          velocidade: { vendasPct: vendas.vendasPct, distratosPct: vendas.distratosPct },
        },
      ],
      personalizadas: vendas.personalizadas,
      custoDistratoPct: vendas.custoDistratoPct,
    },
  };
}

/** Converte qualquer versão conhecida do esquema para a atual. Não altera o objeto recebido. */
export function migrar(doc: unknown): Estudo {
  const e = structuredClone(doc) as { versaoEsquema?: number };
  if (e.versaoEsquema === 1) return v1paraV2(e as EstudoV1);
  if (e.versaoEsquema === VERSAO_ESQUEMA) return e as Estudo;
  throw new Error(`Versão de esquema desconhecida: ${String(e.versaoEsquema)}.`);
}
