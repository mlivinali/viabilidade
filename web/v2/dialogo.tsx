import { useEffect, useRef, useState } from 'react';

/**
 * Diálogos dentro da tela (no lugar de confirm/prompt do navegador).
 * Uso: `if (await confirmar('Remover?')) ...` ou `const nome = await pedirTexto({ titulo: 'Nome' })`.
 * O componente <HospedeDialogo/> precisa estar montado uma vez na aplicação.
 */

interface Pedido {
  titulo: string;
  texto?: string;
  campo?: { rotulo: string; valor: string; dica?: string };
  confirmar: string;
  perigo?: boolean;
  responder: (v: string | boolean | null) => void;
}

let abrirPedido: ((p: Pedido) => void) | null = null;

export function confirmar(titulo: string, opcoes: { texto?: string; confirmar?: string; perigo?: boolean } = {}): Promise<boolean> {
  return new Promise((ok) => {
    if (!abrirPedido) return ok(window.confirm(titulo));
    abrirPedido({ titulo, texto: opcoes.texto, confirmar: opcoes.confirmar ?? 'Confirmar', perigo: opcoes.perigo, responder: (v) => ok(v === true) });
  });
}

export function pedirTexto(o: { titulo: string; texto?: string; rotulo: string; valor?: string; dica?: string; confirmar?: string }): Promise<string | null> {
  return new Promise((ok) => {
    if (!abrirPedido) return ok(window.prompt(o.titulo, o.valor ?? ''));
    abrirPedido({
      titulo: o.titulo,
      texto: o.texto,
      campo: { rotulo: o.rotulo, valor: o.valor ?? '', dica: o.dica },
      confirmar: o.confirmar ?? 'OK',
      responder: (v) => ok(typeof v === 'string' ? v : null),
    });
  });
}

export function HospedeDialogo() {
  const [p, setP] = useState<Pedido | null>(null);
  const [valor, setValor] = useState('');
  const ref = useRef<HTMLInputElement | HTMLButtonElement | null>(null);
  useEffect(() => {
    abrirPedido = (x) => {
      setValor(x.campo?.valor ?? '');
      setP(x);
    };
    return () => {
      abrirPedido = null;
    };
  }, []);
  useEffect(() => {
    if (p) setTimeout(() => ref.current?.focus(), 0);
  }, [p]);
  if (!p) return null;
  const fechar = (v: string | boolean | null) => {
    setP(null);
    p.responder(v);
  };
  const ok = () => fechar(p.campo ? valor.trim() || null : true);
  return (
    <div
      className="dialogo-fundo"
      onMouseDown={(ev) => ev.target === ev.currentTarget && fechar(null)}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') fechar(null);
        if (ev.key === 'Enter' && p.campo) ok();
      }}
    >
      <div className="dialogo" role="dialog" aria-modal="true" aria-label={p.titulo}>
        <h3>{p.titulo}</h3>
        {p.texto && <p>{p.texto}</p>}
        {p.campo && (
          <label className="dialogo-campo">
            <span>{p.campo.rotulo}</span>
            <input ref={(el) => void (ref.current = el)} value={valor} onChange={(ev) => setValor(ev.target.value)} />
            {p.campo.dica && <small>{p.campo.dica}</small>}
          </label>
        )}
        <div className="dialogo-acoes">
          <button className="botao" onClick={() => fechar(null)}>
            Cancelar
          </button>
          <button
            className={`botao ${p.perigo ? 'perigo' : 'primario'}`}
            ref={p.campo ? undefined : (el) => void (ref.current = el)}
            onClick={ok}
            disabled={!!p.campo && !valor.trim()}
          >
            {p.confirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
