import { intervalo, mesDe, ultimoDia } from "./datas";

export const ITENS = ["merenda", "almoco", "janta"] as const;
export type Item = (typeof ITENS)[number];
export type Quantidades = Record<Item, number>;
export type Dia = Quantidades & { data: string; hora?: string };
/** Valores em centavos, válidos a partir de `desde`. */
export type Preco = Quantidades & { desde: string };
export const NOMES: Record<Item, string> = { merenda: "Merenda", almoco: "Almoço", janta: "Janta" };
export const ZERO: Quantidades = { merenda: 0, almoco: 0, janta: 0 };
export const MAXIMO = 999;

export const reais = (centavos: number) => "R$ " + (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });

export function precoEm(precos: Preco[], data: string): Preco | null {
  let r: Preco | null = null;
  for (const p of precos) if (p.desde <= data && (!r || p.desde > r.desde)) r = p;
  return r;
}
export const valorDoDia = (q: Quantidades, p: Preco | null) => (p ? ITENS.reduce((s, i) => s + q[i] * p[i], 0) : 0);

/** Dias que já passaram, desde o início do uso, e ainda não foram confirmados. */
export function diasFaltando(datas: Iterable<string>, inicio: string, ate: string) {
  const tem = new Set(datas);
  return inicio > ate ? [] : intervalo(inicio, ate).filter((d) => !tem.has(d));
}

export type Resumo = {
  mes: string;
  linhas: (Dia & { valor: number })[];
  quantidades: Quantidades;
  valores: Quantidades;
  total: number;
};
export function resumir(mes: string, dias: Dia[], precos: Preco[]): Resumo {
  const r: Resumo = { mes, linhas: [], quantidades: { ...ZERO }, valores: { ...ZERO }, total: 0 };
  for (const d of dias.filter((d) => mesDe(d.data) === mes && d.data <= ultimoDia(mes)).sort((a, b) => a.data.localeCompare(b.data))) {
    const p = precoEm(precos, d.data);
    const valor = valorDoDia(d, p);
    r.linhas.push({ data: d.data, merenda: d.merenda, almoco: d.almoco, janta: d.janta, valor });
    for (const i of ITENS) {
      r.quantidades[i] += d[i];
      r.valores[i] += d[i] * (p?.[i] ?? 0);
    }
    r.total += valor;
  }
  return r;
}
