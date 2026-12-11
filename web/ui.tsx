import { useEffect, useState, type ReactNode } from 'react';
import type { MapaMensal } from '../src/motor/tipos';
import { lerNumero, rotuloMes } from './formato';

/** Campo numérico que aceita vírgula e só confirma ao sair do campo ou teclar Enter. */
export function NumInput(props: {
  valor: number | undefined;
  onChange: (v: number | undefined) => void;
  escala?: number;
  casas?: number;
  vazioPermitido?: boolean;
  largura?: number;
  /** Mostra separador de milhar quando o campo não está em edição. */
  agrupar?: boolean;
}) {
  const escala = props.escala ?? 1;
  const mostrar = (v: number | undefined, agrupar = !!props.agrupar) =>
    v === undefined || !Number.isFinite(v) ? '' : (v * escala).toLocaleString('pt-BR', { maximumFractionDigits: props.casas ?? 6, useGrouping: agrupar });
  const [texto, setTexto] = useState(mostrar(props.valor));
  const [foco, setFoco] = useState(false);
  useEffect(() => {
    if (!foco) setTexto(mostrar(props.valor));
  }, [props.valor, foco]); // eslint-disable-line react-hooks/exhaustive-deps
  const confirmar = () => {
    const n = lerNumero(texto);
    if (n === null) {
      if (props.vazioPermitido) props.onChange(undefined);
      else setTexto(mostrar(props.valor));
      return;
    }
    const v = n / escala;
    if (v !== props.valor) props.onChange(v);
  };
  return (
    <input
      className="num"
      style={props.largura ? { width: props.largura } : undefined}
      value={texto}
      inputMode="decimal"
      onFocus={() => {
        setFoco(true);
        if (props.agrupar) setTexto(mostrar(props.valor, false));
      }}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => {
        setFoco(false);
        confirmar();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function Campo(props: { rotulo: string; dica?: string; children: ReactNode; sufixo?: string }) {
  return (
    <label className="campo" title={props.dica}>
      <span className="rotulo">{props.rotulo}</span>
      <span className="controle">
        {props.children}
        {props.sufixo && <span className="sufixo">{props.sufixo}</span>}
      </span>
    </label>
  );
}

export const Num = (p: { rotulo: string; valor: number | undefined; onChange: (v: number) => void; sufixo?: string; dica?: string }) => (
  <Campo rotulo={p.rotulo} sufixo={p.sufixo} dica={p.dica}>
    <NumInput valor={p.valor} onChange={(v) => p.onChange(v ?? 0)} />
  </Campo>
);

export const NumOpc = (p: { rotulo: string; valor: number | undefined; onChange: (v: number | undefined) => void; sufixo?: string; dica?: string }) => (
  <Campo rotulo={p.rotulo} sufixo={p.sufixo} dica={p.dica}>
    <NumInput valor={p.valor} onChange={p.onChange} vazioPermitido />
  </Campo>
);

export const Pct = (p: { rotulo: string; valor: number | undefined; onChange: (v: number) => void; dica?: string }) => (
  <Campo rotulo={p.rotulo} sufixo="%" dica={p.dica}>
    <NumInput valor={p.valor} escala={100} onChange={(v) => p.onChange(v ?? 0)} />
  </Campo>
);

export const Moeda = (p: { rotulo: string; valor: number | undefined; onChange: (v: number) => void; dica?: string }) => (
  <Campo rotulo={p.rotulo} sufixo="R$" dica={p.dica}>
    <NumInput valor={p.valor} casas={2} onChange={(v) => p.onChange(v ?? 0)} />
  </Campo>
);

export const Texto = (p: { rotulo: string; valor: string; onChange: (v: string) => void; largura?: number }) => (
  <Campo rotulo={p.rotulo}>
    <input value={p.valor} style={p.largura ? { width: p.largura } : undefined} onChange={(e) => p.onChange(e.target.value)} />
  </Campo>
);

export function Escolha<T extends string>(p: { rotulo: string; valor: T; opcoes: [T, string][]; onChange: (v: T) => void }) {
  return (
    <Campo rotulo={p.rotulo}>
      <select value={p.valor} onChange={(e) => p.onChange(e.target.value as T)}>
        {p.opcoes.map(([v, r]) => (
          <option key={v} value={v}>
            {r}
          </option>
        ))}
      </select>
    </Campo>
  );
}

export function Secao(p: { titulo: string; children: ReactNode; acoes?: ReactNode; nota?: ReactNode }) {
  return (
    <section className="secao">
      <header>
        <h3>{p.titulo}</h3>
        {p.acoes}
      </header>
      {p.nota && <p className="nota">{p.nota}</p>}
      {p.children}
    </section>
  );
}

export const Grade = (p: { children: ReactNode }) => <div className="grade">{p.children}</div>;

export function Botao(p: { children: ReactNode; onClick: () => void; tipo?: 'primario' | 'perigo' | 'leve'; title?: string; disabled?: boolean }) {
  return (
    <button className={`botao ${p.tipo ?? ''}`} onClick={p.onClick} title={p.title} disabled={p.disabled} type="button">
      {p.children}
    </button>
  );
}

/**
 * Editor de valores por mês (frações ou R$). Mostra o mês do fluxo e o mês do calendário,
 * com atalho para distribuir igualmente entre dois meses.
 */
export function MapaMes(p: { valor: MapaMensal; onChange: (v: MapaMensal) => void; mesBase: string; percentual?: boolean; total?: boolean }) {
  const linhas = Object.entries(p.valor)
    .map(([m, v]) => [Number(m), v] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const escala = p.percentual ? 100 : 1;
  const [de, setDe] = useState<number | undefined>(undefined);
  const [ate, setAte] = useState<number | undefined>(undefined);
  const [tot, setTot] = useState<number | undefined>(p.percentual ? 1 : undefined);
  const set = (novo: [number, number][]) => {
    const o: MapaMensal = {};
    for (const [m, v] of novo) if (m >= 1) o[m] = (o[m] ?? 0) + v;
    p.onChange(o);
  };
  const soma = linhas.reduce((a, [, v]) => a + v, 0);
  return (
    <div className="mapa">
      <div className="mapa-celulas">
        {linhas.map(([m, v], i) => (
          <span className="mapa-celula" key={`${m}-${i}`}>
            <NumInput valor={m} largura={42} onChange={(n) => set(linhas.map((l, j) => (j === i ? [Math.round(n ?? 1), l[1]] : l)))} />
            {p.mesBase && <span className="cinza">{rotuloMes(p.mesBase, m)}</span>}
            <NumInput valor={v} escala={escala} casas={p.percentual ? 4 : 2} largura={p.percentual ? 64 : 96} onChange={(n) => set(linhas.map((l, j) => (j === i ? [l[0], n ?? 0] : l)))} />
            <button className="x" onClick={() => set(linhas.filter((_, j) => j !== i))} title="Remover">
              ×
            </button>
          </span>
        ))}
        {!linhas.length && <span className="cinza">nenhum mês</span>}
      </div>
      <div className={`mapa-soma ${p.percentual && linhas.length && Math.abs(soma - 1) > 1e-4 ? 'alerta' : ''}`}>
        Soma: {p.percentual ? `${(soma * 100).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%` : soma.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </div>
      <div className="mapa-acoes">
        <button className="botao leve" onClick={() => set([...linhas, [(linhas.at(-1)?.[0] ?? 0) + 1, 0]])}>
          + mês
        </button>
        <span className="cinza">distribuir</span>
        <NumInput valor={tot} escala={escala} largura={70} onChange={setTot} vazioPermitido />
        <span className="cinza">{p.percentual ? '%' : 'R$'} do mês</span>
        <NumInput valor={de} largura={44} onChange={setDe} vazioPermitido />
        <span className="cinza">ao</span>
        <NumInput valor={ate} largura={44} onChange={setAte} vazioPermitido />
        <button
          className="botao leve"
          disabled={!de || !ate || ate < de || tot === undefined}
          onClick={() => {
            const n = ate! - de! + 1;
            const novo: [number, number][] = [];
            for (let m = de!; m <= ate!; m++) novo.push([m, tot! / n]);
            set(novo);
          }}
        >
          aplicar
        </button>
      </div>
    </div>
  );
}

/** Lista editável genérica com adicionar e remover. */
export function Lista<T>(p: {
  itens: T[];
  onChange: (v: T[]) => void;
  novo: () => T;
  render: (item: T, set: (v: T) => void, i: number) => ReactNode;
  rotuloNovo?: string;
}) {
  return (
    <div className="lista">
      {p.itens.map((it, i) => (
        <div className="item" key={i}>
          <div className="corpo">{p.render(it, (v) => p.onChange(p.itens.map((x, j) => (j === i ? v : x))), i)}</div>
          <button className="x" title="Remover" onClick={() => p.onChange(p.itens.filter((_, j) => j !== i))}>
            ×
          </button>
        </div>
      ))}
      <Botao tipo="leve" onClick={() => p.onChange([...p.itens, p.novo()])}>
        + {p.rotuloNovo ?? 'adicionar'}
      </Botao>
    </div>
  );
}
