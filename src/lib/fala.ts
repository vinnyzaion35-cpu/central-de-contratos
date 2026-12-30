import { ITENS, MAXIMO, ZERO, type Item, type Quantidades } from "./conta";
import { dataValida, mesAnterior, mesDe, somarDias } from "./datas";

const NUM: Record<string, number> = {
  zero: 0, nenhum: 0, nenhuma: 0, sem: 0, nao: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, meia: 6,
  sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16,
  dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, cento: 100,
};
const itemDe = (p: string): Item | null =>
  /^(merenda|lanche)/.test(p) ? "merenda" : /^almoco/.test(p) ? "almoco" : /^janta/.test(p) ? "janta" : null;

export type Leitura =
  | { ok: true; q: Partial<Quantidades>; data: string | null; soma: boolean }
  | { ok: false; motivo: "nada" | "data" | "exagero" };

/** "dia 27" é o dia 27 mais recente que já chegou. */
function dataDoDia(n: number, hoje: string) {
  const dd = String(n).padStart(2, "0");
  const neste = `${mesDe(hoje)}-${dd}`;
  if (dataValida(neste) && neste <= hoje) return neste;
  const antes = `${mesAnterior(mesDe(hoje))}-${dd}`;
  return dataValida(antes) ? antes : null;
}

/** Separa a frase em quantidades. Regras fixas: nunca inventa um número que não foi dito. */
export function ler(texto: string, hoje: string): Leitura {
  const palavras = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z]+|\d+/g) ?? [];
  const q: Partial<Quantidades> = {};
  let numero: number | null = null; // número ouvido, ainda sem refeição
  let espera: Item | null = null; // refeição ouvida, ainda sem número
  let data: string | null = null;
  let dia: number | null = null;
  let aguardaDia = false;
  let soma = false;

  for (const [i, p] of palavras.entries()) {
    const antes = palavras[i - 1];
    const item = itemDe(p);
    const porExtenso = !/^\d/.test(p);
    const v = porExtenso ? NUM[p] : Number(p);

    if (item) {
      aguardaDia = false;
      if (numero === null) espera = item;
      else if (espera) { q[espera] = numero; espera = item; numero = null; }
      else { q[item] = numero; numero = null; }
    } else if (p === "dia") aguardaDia = antes !== "bom";
    else if (aguardaDia && (v !== undefined || p === "primeiro")) { dia = v ?? 1; aguardaDia = false; }
    else if (p === "ontem") data = somarDias(hoje, -1);
    else if (p === "anteontem") data = somarDias(hoje, -2);
    else if (p === "hoje") data = hoje;
    else if (p === "mais") soma = true;
    else if (/^duzias?$/.test(p)) numero = antes === "meia" ? 6 : (numero ?? 1) * 12;
    else if (v !== undefined) {
      const composto = porExtenso && antes === "e" && NUM[palavras[i - 2] ?? ""] !== undefined;
      const cabe = (n: number) => (n >= 100 && n % 100 === 0 && v > 0 && v < 100) || (n >= 20 && n % 10 === 0 && v > 0 && v < 10);
      if (composto && dia !== null && numero === null && cabe(dia)) dia += v;
      else if (composto && numero !== null && cabe(numero)) numero += v;
      else {
        if (espera && numero !== null) { q[espera] = numero; espera = null; }
        numero = v;
      }
    }
  }
  if (espera && numero !== null) q[espera] = numero;

  if (!Object.keys(q).length) {
    const t = palavras.join(" ");
    if (/\bnao (teve|houve|foi|vendi|vendeu|saiu)( \w+)? ?(nada|refeicao|refeicoes)\b|\b(nenhuma refeicao|sem refeicao)\b/.test(t)) Object.assign(q, ZERO);
    else return { ok: false, motivo: "nada" };
  }
  if (dia !== null) {
    data = dataDoDia(dia, hoje);
    if (!data) return { ok: false, motivo: "data" };
  }
  if (ITENS.some((i) => (q[i] ?? 0) > MAXIMO)) return { ok: false, motivo: "exagero" };
  return { ok: true, q, data, soma };
}

export function aplicar(atual: Quantidades | undefined, l: Leitura & { ok: true }): Quantidades {
  const r = { ...ZERO, ...(atual && { merenda: atual.merenda, almoco: atual.almoco, janta: atual.janta }) };
  for (const i of ITENS) if (l.q[i] !== undefined) r[i] = Math.min(MAXIMO, (l.soma ? r[i] : 0) + l.q[i]!);
  return r;
}
