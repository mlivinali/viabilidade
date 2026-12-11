import type { Estudo } from '../src/motor/tipos';

export interface ItemLista {
  id: string;
  nome: string;
  versao: number;
  atualizadoEm: string;
}
export interface EstudoSalvo extends ItemLista {
  dados: Estudo;
}
export interface Versao {
  versao: number;
  criadoEm: string;
  nome: string;
  rotulo?: string;
}

export class NaoAutenticado extends Error {}
export class ErroHttp extends Error {
  constructor(
    msg: string,
    public status: number,
  ) {
    super(msg);
  }
}

async function req<T>(metodo: string, url: string, corpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: metodo,
    headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    credentials: 'same-origin',
  });
  if (r.status === 401) throw new NaoAutenticado();
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`;
    try {
      msg = (await r.json()).erro ?? msg;
    } catch {
      /* corpo não é JSON */
    }
    throw new ErroHttp(msg, r.status);
  }
  return r.status === 204 ? (undefined as T) : r.json();
}

export const api = {
  entrar: (senha: string) => req<void>('POST', '/api/entrar', { senha }),
  sair: () => req<void>('POST', '/api/sair'),
  listar: () => req<ItemLista[]>('GET', '/api/estudos'),
  abrir: (id: string) => req<EstudoSalvo>('GET', `/api/estudos/${id}`),
  criar: (dados: Estudo) => req<EstudoSalvo>('POST', '/api/estudos', { dados }),
  salvar: (id: string, versao: number, dados: Estudo, marco?: string) => req<EstudoSalvo>('PUT', `/api/estudos/${id}`, { versao, dados, marco }),
  arquivar: (id: string) => req<void>('DELETE', `/api/estudos/${id}`),
  versoes: (id: string) => req<Versao[]>('GET', `/api/estudos/${id}/versoes`),
  versao: (id: string, v: number) => req<{ dados: Estudo }>('GET', `/api/estudos/${id}/versoes/${v}`),
};
