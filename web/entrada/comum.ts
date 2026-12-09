import type { Resultado } from '../../src/motor/calcular';
import type { Estudo } from '../../src/motor/tipos';

export interface PropsAba {
  e: Estudo;
  /** Aplica uma alteração sobre uma cópia do estudo. */
  set: (f: (d: Estudo) => void) => void;
  r: Resultado | null;
}

export const novoId = (prefixo: string) => `${prefixo}-${Math.random().toString(36).slice(2, 8)}`;
