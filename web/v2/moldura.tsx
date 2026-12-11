import { useState, type ReactNode } from 'react';
import type { Resultado } from '../../src/motor/calcular';
import type { Estudo, Parcelamento } from '../../src/motor/tipos';
import { NumInput } from '../ui';
import { moeda, pct, rotuloMes } from '../formato';
import { ETAPA_DA_RESSALVA, ETAPAS, type Etapa, type IdEtapa } from './etapas';

/** ⓘ com a explicação do campo; abre ao passar o mouse ou ao clicar. */
export function Ajuda({ children }: { children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <span className="ajuda" onMouseEnter={() => setAberta(true)} onMouseLeave={() => setAberta(false)}>
      <button type="button" aria-label="Ajuda" onClick={() => setAberta((a) => !a)}>
        ⓘ
      </button>
      {aberta && <span className="ajuda-texto">{children}</span>}
    </span>
  );
}

export function CabecalhoEtapa({ etapa }: { etapa: Etapa }) {
  const i = ETAPAS.findIndex((x) => x.id === etapa.id);
  return (
    <header className="cab-etapa">
      <div className="cab-etapa-fase">
        {etapa.fase}
        {i > 0 && (
          <span>
            {' '}
            · etapa {i} de {ETAPAS.length - 1}
          </span>
        )}
      </div>
      <h1>{etapa.titulo}</h1>
      <p>{etapa.pergunta}</p>
    </header>
  );
}

/** Explicação da etapa: o que ela representa, como entra no caixa e no resultado. */
export function ComoFunciona({ children }: { children: ReactNode }) {
  return (
    <details className="como-funciona" open>
      <summary>Como esta etapa funciona</summary>
      <div>{children}</div>
    </details>
  );
}

export function Bloco(props: { n?: number; titulo: string; subtitulo?: string; acoes?: ReactNode; children: ReactNode; rodape?: ReactNode }) {
  return (
    <section className="bloco">
      <header>
        <div>
          <h2>
            {props.n !== undefined && <span className="bloco-n">{props.n}</span>}
            {props.titulo}
          </h2>
          {props.subtitulo && <p>{props.subtitulo}</p>}
        </div>
        {props.acoes && <div className="bloco-acoes">{props.acoes}</div>}
      </header>
      {props.children}
      {props.rodape && <p className="bloco-rodape">{props.rodape}</p>}
    </section>
  );
}

export interface ItemConferencia {
  rotulo: string;
  valor: string;
  nota?: string;
  estado?: 'ok' | 'alerta' | 'neutro';
}

/** Faixa que fecha a etapa: os números que ela produz, para conferir antes de seguir. */
export function Conferencia({ itens, titulo = 'Conferência da etapa' }: { itens: ItemConferencia[]; titulo?: string }) {
  return (
    <section className="conferencia">
      <h2>{titulo}</h2>
      <div className="conferencia-itens">
        {itens.map((x) => (
          <div key={x.rotulo} className={`conf ${x.estado ?? 'neutro'}`}>
            <span className="conf-rotulo">{x.rotulo}</span>
            <span className="conf-valor">
              {x.estado === 'ok' && <span aria-hidden>✓ </span>}
              {x.estado === 'alerta' && <span aria-hidden>! </span>}
              {x.valor}
            </span>
            {x.nota && <span className="conf-nota">{x.nota}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}

export function NavEtapas({ atual, ir }: { atual: IdEtapa; ir: (id: IdEtapa) => void }) {
  const i = ETAPAS.findIndex((x) => x.id === atual);
  const ant = ETAPAS[i - 1];
  const prox = ETAPAS[i + 1];
  return (
    <nav className="nav-etapas">
      {ant ? (
        <button onClick={() => ir(ant.id)}>
          <small>← anterior</small>
          {ant.titulo}
        </button>
      ) : (
        <span />
      )}
      {prox && (
        <button className="prox" onClick={() => ir(prox.id)}>
          <small>próxima etapa →</small>
          {prox.titulo}
        </button>
      )}
    </nav>
  );
}

/** Régua fixa no rodapé: o efeito de cada alteração aparece aqui, em qualquer etapa. */
export function Regua({ r, e, abrirRessalvas }: { r: Resultado | null; e: Estudo; abrirRessalvas: () => void }) {
  if (!r) return <footer className="regua erro">O estudo não pôde ser calculado. Veja a mensagem no topo da etapa.</footer>;
  const i = r.indicadores;
  const imp = r.ressalvas.filter((x) => x.nivel === 'IMPEDITIVA').length;
  const itens: [string, string, 'bom' | 'ruim' | ''][] = [
    ['VGV líquido', moeda(r.mix.vgvLiquido), ''],
    ['Custo da obra', moeda(r.obra.custoTotal), ''],
    ['Lucro', moeda(r.dre.lucroLiquido), r.dre.lucroLiquido >= 0 ? 'bom' : 'ruim'],
    ['Margem', pct(r.dre.margemReceita, 1), r.dre.margemReceita >= 0 ? 'bom' : 'ruim'],
    ['VPL', moeda(i.vpl), i.vpl >= 0 ? 'bom' : 'ruim'],
    ['TIR (MIRR) a.a.', i.mirrAa === null ? '—' : pct(i.mirrAa, 1), i.mirrAa === null ? '' : i.mirrAa >= e.tmaAa ? 'bom' : 'ruim'],
    ['Exposição máx.', moeda(Math.abs(i.exposicaoMaxima)), ''],
    ['Payback', i.paybackDefinitivo === null ? 'não ocorre' : rotuloMes(e.mesBase, i.paybackDefinitivo), i.paybackDefinitivo === null ? 'ruim' : ''],
  ];
  return (
    <footer className="regua">
      {itens.map(([n, v, c]) => (
        <div key={n} className={c}>
          <small>{n}</small>
          <b>{v}</b>
        </div>
      ))}
      <button className={`regua-ressalvas ${imp ? 'imp' : r.ressalvas.length ? 'obs' : 'ok'}`} onClick={abrirRessalvas}>
        {imp ? `${imp} pendência${imp > 1 ? 's' : ''}` : r.ressalvas.length ? `${r.ressalvas.length} observaç${r.ressalvas.length > 1 ? 'ões' : 'ão'}` : 'sem ressalvas'}
      </button>
    </footer>
  );
}

/** Aviso nas etapas que ainda usam o conteúdo antigo (protótipo). */
export function AvisoTelaAntiga() {
  return <p className="aviso-antiga">Protótipo: o conteúdo desta etapa ainda é o da versão anterior. Só a moldura (navegação, cabeçalho e régua) já é a nova.</p>;
}

export interface MarcoTempo {
  mes: number;
  rotulo: string;
  detalhe?: string;
}

/** Linha do tempo do estudo: marcos (lançamento, obra, entrega, repasse) sobre uma régua de meses. */
export function LinhaDoTempo({ marcos, meses, mesBase, faixas }: { marcos: MarcoTempo[]; meses: number; mesBase: string; faixas: { de: number; ate: number; rotulo: string; cor: string }[] }) {
  const x = (m: number) => `${((m - 0.5) / meses) * 100}%`;
  const larg = (de: number, ate: number) => `${((ate - de + 1) / meses) * 100}%`;
  const ordenados = [...marcos].sort((a, b) => a.mes - b.mes);
  return (
    <div className="tempo">
      <div className="tempo-faixas">
        {faixas.map((f) => (
          <div key={f.rotulo} className="tempo-faixa" style={{ left: `${((f.de - 1) / meses) * 100}%`, width: larg(f.de, f.ate), background: f.cor }}>
            <span>{f.rotulo}</span>
          </div>
        ))}
      </div>
      <div className="tempo-regua">
        {ordenados.map((m) => (
          <span key={m.rotulo} className="tempo-pino" style={{ left: x(m.mes) }} />
        ))}
      </div>
      <div className="tempo-marcos">
        {ordenados.map((m) => (
          <div key={m.rotulo} className="tempo-marco">
            <small>{m.rotulo}</small>
            <b>{rotuloMesLongo(mesBase, m.mes)}</b>
            <span>
              mês {m.mes}
              {m.detalhe ? ` · ${m.detalhe}` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function rotuloMesLongo(mesBase: string, m: number): string {
  const [a, mm] = mesBase.split('-').map(Number);
  const t = a * 12 + (mm - 1) + m;
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  return `${nomes[t % 12]}/${Math.floor(t / 12)}`;
}

/**
 * Campo do formulário v2: rótulo, ⓘ, dica de unidade, o controle e, embaixo, o valor que o sistema
 * calcula a partir dele (ex.: % → R$). Campos só de leitura usam `calculado` sem `children`.
 */
export function CampoV2(props: { rotulo: string; dica?: string; ajuda?: ReactNode; children?: ReactNode; calculado?: ReactNode; largo?: boolean; leitura?: boolean }) {
  return (
    <div className={`campo-v2 ${props.largo ? 'largo' : ''} ${props.leitura ? 'leitura' : ''}`}>
      <div className="campo-v2-rotulo">
        <span>{props.rotulo}</span>
        {props.ajuda && <Ajuda>{props.ajuda}</Ajuda>}
        {props.dica && <small>{props.dica}</small>}
      </div>
      {props.children && <div className="campo-v2-controle">{props.children}</div>}
      {props.calculado !== undefined && <div className="campo-v2-calc">{props.calculado}</div>}
    </div>
  );
}

export function GradeCampos({ children, colunas = 4 }: { children: ReactNode; colunas?: number }) {
  return (
    <div className="grade-campos" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}>
      {children}
    </div>
  );
}

/** Pendências e observações do motor que pertencem a esta etapa, no topo da página. */
export function RessalvasDaEtapa({ r, id }: { r: Resultado | null; id: IdEtapa }) {
  if (!r) return null;
  const minhas = r.ressalvas.filter((x) => (ETAPA_DA_RESSALVA[x.codigo] ?? 'visao') === id);
  if (!minhas.length) return null;
  return (
    <div className="ressalvas-etapa">
      {minhas.map((x, k) => (
        <div key={k} className={`ressalva-etapa ${x.nivel === 'IMPEDITIVA' ? 'pendente' : 'atencao'}`}>
          <b>{x.nivel === 'IMPEDITIVA' ? 'Pendência' : 'Observação'}:</b> {x.mensagem}
        </div>
      ))}
    </div>
  );
}

/** Escolha entre poucas opções, todas visíveis (no lugar de um select). */
export function Segmentado<T extends string>({ valor, opcoes, onChange }: { valor: T; opcoes: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmentado" role="radiogroup">
      {opcoes.map(([v, rot]) => (
        <button key={v} type="button" role="radio" aria-checked={v === valor} className={v === valor ? 'ativo' : ''} onClick={() => onChange(v)}>
          {rot}
        </button>
      ))}
    </div>
  );
}

/** Cronograma de pagamentos só de leitura: mês, data e valor dos meses com movimento. */
export function CronogramaLeitura({ fluxo, mesBase, titulo }: { fluxo: number[]; mesBase: string; titulo?: string }) {
  const meses = fluxo.map((v, k) => [k + 1, v] as const).filter(([, v]) => Math.abs(v) > 0.005);
  const total = meses.reduce((a, [, v]) => a + v, 0);
  if (!meses.length) return <p className="cinza">Sem pagamentos no cronograma.</p>;
  return (
    <details className="cronograma-leitura" open={meses.length <= 6}>
      <summary>
        {titulo ?? 'Cronograma'}: {meses.length} {meses.length === 1 ? 'pagamento' : 'pagamentos'}, de {rotuloMes(mesBase, meses[0][0])} a{' '}
        {rotuloMes(mesBase, meses[meses.length - 1][0])} · total {moeda(total)}
      </summary>
      <table className="tabela-v2 compacta">
        <thead>
          <tr>
            <th>Mês</th>
            <th>Data</th>
            <th className="dir">Valor</th>
            <th className="dir">% do total</th>
          </tr>
        </thead>
        <tbody>
          {meses.map(([m, v]) => (
            <tr key={m}>
              <td>{m}</td>
              <td>{rotuloMes(mesBase, m)}</td>
              <td className="dir">{moeda(v)}</td>
              <td className="dir cinza">{pct(v / total, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Liga um cronograma próprio (1º mês e parcelas) para um custo do terreno. */
export function PagamentoProprio(p: { valor: number; c?: Parcelamento; mesBase: string; onChange: (v: Parcelamento | undefined) => void; rotulo?: string }) {
  return (
    <div className="pag-proprio">
      <label>
        <input type="checkbox" checked={!!p.c} onChange={(ev) => p.onChange(ev.target.checked ? { mesInicio: 1, nParcelas: 1 } : undefined)} /> pagamento próprio
        {p.rotulo ? ` (${p.rotulo})` : ''}
      </label>
      {p.c && (
        <div className="pag-proprio-campos">
          mês <NumInput valor={p.c.mesInicio} casas={0} largura={44} onChange={(v) => p.onChange({ ...p.c!, mesInicio: Math.max(1, Math.round(v ?? 1)) })} /> em{' '}
          <NumInput valor={p.c.nParcelas} casas={0} largura={40} onChange={(v) => p.onChange({ ...p.c!, nParcelas: Math.max(1, Math.round(v ?? 1)) })} />×{' '}
          <span className="cinza">
            {moeda(p.valor / Math.max(1, p.c.nParcelas))} a partir de {rotuloMesLongo(p.mesBase, p.c.mesInicio)}
          </span>
        </div>
      )}
    </div>
  );
}
