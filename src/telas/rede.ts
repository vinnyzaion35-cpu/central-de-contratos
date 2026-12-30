import type { Quantidades } from "@/lib/conta";

export class Falha extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}
/** status 0 = sem internet; o pedido pode ser repetido depois. */
export async function pedir<T>(url: string, op: RequestInit = {}): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { signal: AbortSignal.timeout(25_000), ...op }); } catch { throw new Falha(0, "Sem internet agora."); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Falha(r.status, j?.erro ?? "Algo deu errado. Tente de novo.");
  if (j === null) throw new Falha(0, "Sem internet agora.");
  return j as T;
}
export const mandar = <T,>(url: string, metodo: string, dados: unknown = {}) =>
  pedir<T>(url, { method: metodo, headers: { "content-type": "application/json" }, body: JSON.stringify(dados) });

export type Mapa = Record<string, Quantidades>;
export function guardado<T>(chave: string, padrao: T): T {
  try { const v = localStorage.getItem(chave); return v ? (JSON.parse(v) as T) : padrao; } catch { return padrao; }
}
/** Devolve false quando o celular não deixou guardar. */
export function guardar(chave: string, v: unknown) {
  try { localStorage.setItem(chave, JSON.stringify(v)); return true; } catch { return false; }
}
