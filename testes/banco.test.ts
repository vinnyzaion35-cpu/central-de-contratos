import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { aparelhoDe, entrar } from "@/lib/acesso";
import { banco } from "@/lib/banco";
import { envioPorFicha, estado, linkWhatsApp, marcarEnviado, painel, prepararEnvio, revogar, salvarConfig, salvarDia, salvarPreco } from "@/lib/dados";
import { assinar, lembrar } from "@/lib/lembrete";
import { gerarPlanilha } from "@/lib/planilha";
import { intervalo } from "@/lib/datas";

// Só roda contra um banco de teste local e descartável.
const url = process.env.TESTE_DATABASE_URL;
if (url && !/@?(localhost|127\.0\.0\.1)/.test(url)) throw new Error("TESTE_DATABASE_URL precisa ser local");
const DIA1 = new Date("2027-01-01T12:00:00Z");
const DEZ31 = new Date("2026-12-31T12:00:00Z");

describe.skipIf(!url)("com banco", () => {
  let ap = "";
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.CODIGO_DONA = "12345678";
    process.env.CODIGO_ADMIN = "codigo-admin-teste";
    await banco().unsafe("drop schema if exists caderno cascade;" + readFileSync("sql/001_inicial.sql", "utf8"));
  });
  afterAll(() => banco().end());

  it("entra com código, reconhece e revoga o aparelho", async () => {
    expect(await entrar("errado", "a")).toBe("errado");
    const r = await entrar(" 1234 5678 ", "a");
    if (typeof r === "string") throw new Error(r);
    expect(r.papel).toBe("dona");
    ap = (await aparelhoDe(r.chave))!.id;
    const adm = await entrar("codigo-admin-teste", "a");
    if (typeof adm === "string") throw new Error(adm);
    const id = (await aparelhoDe(adm.chave))!.id;
    await revogar(id);
    expect(await aparelhoDe(adm.chave)).toBeNull();
    expect(await aparelhoDe("inventada")).toBeNull();
  });
  it("trava depois de muitas tentativas, mesmo com o código certo", async () => {
    await Promise.all(Array.from({ length: 9 }, () => entrar("x", "atacante")));
    expect(await entrar("12345678", "atacante")).toBe("espere");
    expect(typeof (await entrar("12345678", "ela"))).toBe("object");
  });
  it("recusa data futura e quantidade inválida", async () => {
    await expect(salvarDia("2027-01-02", { merenda: 1, almoco: 1, janta: 1 }, ap, DIA1)).rejects.toThrow("ainda não chegou");
    for (const m of [-1, 1.5, 1000, "2", null]) await expect(salvarDia("2026-12-30", { merenda: m, almoco: 1, janta: 1 }, ap, DIA1)).rejects.toThrow("Quantidade");
  });
  it("salva, corrige e guarda histórico só quando muda", async () => {
    await salvarDia("2026-12-30", { merenda: 1, almoco: 2, janta: 2 }, ap, DIA1);
    await salvarDia("2026-12-30", { merenda: 1, almoco: 2, janta: 2 }, ap, DIA1);
    await salvarDia("2026-12-30", { merenda: 1, almoco: 3, janta: 2 }, ap, DIA1);
    const { historico } = await painel();
    expect(historico.map((h) => [h.antes?.almoco ?? null, h.depois.almoco])).toEqual([[2, 3], [null, 2]]);
  });
  it("não deixa enviar sem configuração, com mês aberto ou com dia em branco", async () => {
    await expect(prepararEnvio("2026-12", DIA1)).rejects.toThrow("configurar");
    await salvarConfig({ nome: "Contratante", whatsapp: "(88) 95555-0100", inicio: "2026-12-29" }, DIA1);
    await salvarPreco({ desde: "2026-12-01", merenda: 100, almoco: 200, janta: 300 });
    await expect(prepararEnvio("2026-12", DEZ31)).rejects.toThrow("não terminou");
    await expect(prepararEnvio("2026-12", DIA1)).rejects.toThrow("sem anotar");
    expect(await estado("dona", DEZ31)).toMatchObject({ hoje: "2026-12-31", paraEnviar: null });
    expect((await estado("dona", DIA1)).paraEnviar).toBe("2026-12");
  });
  it("congela a planilha e cria versão nova só na correção", async () => {
    for (const d of intervalo("2026-12-29", "2026-12-31")) await salvarDia(d, { merenda: 1, almoco: 2, janta: 1 }, ap, DIA1);
    const a = await prepararEnvio("2026-12", DIA1);
    expect(a.resumo.total).toBe(3 * (100 + 400 + 300));
    expect((await prepararEnvio("2026-12", DIA1)).ficha).toBe(a.ficha);
    await marcarEnviado(a.id);
    expect((await estado("dona", DIA1)).paraEnviar).toBeNull();
    await salvarPreco({ desde: "2027-01-01", merenda: 900, almoco: 900, janta: 900 });
    expect((await prepararEnvio("2026-12", DIA1)).ficha).toBe(a.ficha);
    await salvarDia("2026-12-31", { merenda: 0, almoco: 2, janta: 1 }, ap, DIA1);
    const b = await prepararEnvio("2026-12", DIA1);
    expect([b.versao, b.enviado, b.resumo.total]).toEqual([2, false, 2300]);
    expect((await envioPorFicha(a.ficha))!.conteudo.total).toBe(2400);
    expect(decodeURIComponent(linkWhatsApp("5588955550100", b, "https://x.y"))).toContain(`versão 2).\n\nMerenda: 2 = R$ 2,00\nAlmoço: 6 = R$ 12,00\nJanta: 3 = R$ 9,00\n*Total: R$ 23,00*\n\nBaixar a planilha: https://x.y/planilha/${b.ficha}`);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await gerarPlanilha((await envioPorFicha(b.ficha))!.conteudo, 2)) as never);
    const ws = wb.worksheets[0]!;
    expect(ws.getCell("A10").value).toBe("29/12");
    expect(ws.getCell("F13").value).toMatchObject({ formula: "SUM(F10:F12)", result: 23 });
    expect(await envioPorFicha("x".repeat(32))).toBeNull();
  });
  it("lembra só quando falta anotar e limpa aparelho que saiu", async () => {
    Object.assign(process.env, { VAPID_PUBLICA: "a", VAPID_PRIVADA: "b", VAPID_CONTATO: "mailto:x@example.com" });
    const keys = { p256dh: "p", auth: "a" };
    await expect(assinar({ endpoint: "https://interno.local/x", keys }, ap)).rejects.toThrow();
    await expect(assinar({ endpoint: "https://evilpush.apple.com.br/x", keys }, ap)).rejects.toThrow();
    await assinar({ endpoint: "https://web.push.apple.com/abc", keys }, ap);
    const ok = vi.fn().mockResolvedValue({});
    expect(await lembrar(DEZ31, ok)).toBe(0);
    expect(await lembrar(DIA1, ok)).toBe(1);
    await lembrar(DIA1, vi.fn().mockRejectedValue({ statusCode: 410 }));
    expect(await lembrar(DIA1, ok)).toBe(0);
  });
});
