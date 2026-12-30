import { describe, expect, it } from "vitest";
import { aplicar, ler } from "@/lib/fala";
import { diasFaltando, resumir } from "@/lib/conta";
import { dataValida, hojeEm, horaEm, mesAnterior, mesSeguinte, nomeDia, ultimoDia } from "@/lib/datas";

const HOJE = "2026-12-29";
describe("fala", () => {
  it.each([
    ["hoje foram uma merenda, 2 almoços e 2 jantas", { merenda: 1, almoco: 2, janta: 2 }, HOJE],
    ["Uma merenda, dois almoços e duas jantas.", { merenda: 1, almoco: 2, janta: 2 }, null],
    ["ontem foram vinte e duas jantas", { janta: 22 }, "2026-12-28"],
    ["cento e vinte almoços", { almoco: 120 }, null],
    ["merenda 3 e 2 almoços", { merenda: 3, almoco: 2 }, null],
    ["de almoço foram 2 e de janta 3", { almoco: 2, janta: 3 }, null],
    ["merenda vinte, duas jantas", { merenda: 20, janta: 2 }, null],
    ["dia vinte e sete 3 almoços", { almoco: 3 }, "2026-12-27"],
    ["dia 27, 3 almoços e 2 jantas", { almoco: 3, janta: 2 }, "2026-12-27"],
    ["dia 12 duas merendas e nenhuma janta", { merenda: 2, janta: 0 }, "2026-12-12"],
    ["não teve janta", { janta: 0 }, null],
    ["hoje não teve nada", { merenda: 0, almoco: 0, janta: 0 }, HOJE],
    ["bom dia, 3 almoços", { almoco: 3 }, null],
    ["meia dúzia de merendas e uma dúzia de jantares", { merenda: 6, janta: 12 }, null],
    ["2 almoços, não, 3 almoços", { almoco: 3 }, null],
    ["dia primeiro 4 jantas", { janta: 4 }, "2026-12-01"],
  ])("%s", (t, q, data) => expect(ler(t, HOJE)).toMatchObject({ ok: true, q, data }));
  it("não inventa quando não entende", () => {
    for (const t of ["", "oi tudo bem", "almoço", "3", "não"]) expect(ler(t, HOJE)).toEqual({ ok: false, motivo: "nada" });
    expect(ler("5000 almoços", HOJE)).toEqual({ ok: false, motivo: "exagero" });
    expect(ler("dia 45 2 almoços", HOJE)).toEqual({ ok: false, motivo: "data" });
  });
  it("dia que ainda não chegou é do mês passado", () => {
    expect(ler("dia 31 foram 2 jantas", "2027-01-01")).toMatchObject({ data: "2026-12-31" });
    expect(ler("dia 30 foram 2 jantas", "2027-03-05")).toEqual({ ok: false, motivo: "data" });
  });
  it("parcial preserva, 'mais' soma", () => {
    const a = { merenda: 1, almoco: 2, janta: 2 };
    const l = (t: string) => ler(t, HOJE) as Extract<ReturnType<typeof ler>, { ok: true }>;
    expect(aplicar(a, l("3 almoços"))).toEqual({ merenda: 1, almoco: 3, janta: 2 });
    expect(aplicar(a, l("mais um almoço"))).toEqual({ merenda: 1, almoco: 3, janta: 2 });
  });
});
describe("datas", () => {
  it("vira o dia à meia-noite de Brasília", () => {
    expect(hojeEm(new Date("2027-01-01T02:59:00Z"))).toBe("2026-12-31");
    expect(hojeEm(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01-01");
    expect(horaEm(new Date("2027-01-01T03:00:00Z"))).toBe(0);
  });
  it("meses e nomes", () => {
    expect([mesAnterior("2027-01"), mesSeguinte("2026-12"), ultimoDia("2028-02")]).toEqual(["2026-12", "2027-01", "2028-02-29"]);
    expect(dataValida("2026-02-30")).toBe(false);
    expect(nomeDia("2026-12-27", HOJE)).toBe("Domingo, dia 27");
  });
});
describe("conta", () => {
  const precos = [{ desde: "2026-01-01", merenda: 100, almoco: 200, janta: 300 }, { desde: "2026-12-10", merenda: 150, almoco: 200, janta: 300 }];
  it("usa o preço de cada dia e ignora outros meses", () => {
    const d = (data: string) => ({ data, merenda: 1, almoco: 1, janta: 0 });
    const r = resumir("2026-12", [d("2026-12-10"), d("2026-12-09"), d("2026-11-30")], precos);
    expect(r.linhas.map((l) => [l.data, l.valor])).toEqual([["2026-12-09", 300], ["2026-12-10", 350]]);
    expect([r.total, r.valores.merenda, r.quantidades.almoco]).toEqual([650, 250, 2]);
  });
  it("acha dias esquecidos só desde o início", () => {
    expect(diasFaltando(["2026-12-26"], "2026-12-25", "2026-12-28")).toEqual(["2026-12-25", "2026-12-27", "2026-12-28"]);
    expect(diasFaltando([], "2026-12-30", "2026-12-29")).toEqual([]);
  });
});
