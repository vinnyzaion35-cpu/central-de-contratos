import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { banco } from "./banco";

export type Papel = "dona" | "admin";
export type Aparelho = { id: string; papel: Papel };
export const COOKIE = "caderno";
export const DURACAO = 60 * 60 * 24 * 400;
const resumo = (t: string) => createHash("sha256").update(t).digest();
const igual = (a: string, b: string) => timingSafeEqual(resumo(a), resumo(b));

/** Troca o código por uma chave permanente do aparelho. */
export async function entrar(codigo: string, origem: string): Promise<{ chave: string; papel: Papel } | "errado" | "espere"> {
  const sql = banco();
  const quem = resumo(origem).toString("hex");
  // Registra antes de conferir, para tentativas simultâneas também contarem.
  await sql`delete from caderno.tentativas where em < now() - interval '1 day'`;
  await sql`insert into caderno.tentativas (origem) values (${quem})`;
  const [n] = await sql<{ daqui: number; todas: number }[]>`
    select count(*) filter (where origem = ${quem})::int as daqui, count(*)::int as todas
    from caderno.tentativas where em > now() - interval '15 minutes'`;
  if (n!.daqui > 8 || n!.todas > 60) return "espere";

  const { CODIGO_ADMIN: admin = "", CODIGO_DONA: dona = "" } = process.env;
  const limpo = codigo.trim();
  const papel: Papel | null =
    admin.length >= 12 && igual(limpo, admin) ? "admin" : dona.length >= 8 && igual(limpo.replace(/\s/g, ""), dona) ? "dona" : null;
  if (!papel) return "errado";
  const chave = randomBytes(32).toString("base64url");
  await sql`insert into caderno.aparelhos (chave, papel) values (${resumo(chave).toString("hex")}, ${papel})`;
  await sql`delete from caderno.tentativas where origem = ${quem}`;
  return { chave, papel };
}

export async function aparelhoDe(chave: string | undefined): Promise<Aparelho | null> {
  if (!chave) return null;
  const [a] = await banco()<Aparelho[]>`
    select id::text, papel from caderno.aparelhos where chave = ${resumo(chave).toString("hex")} and revogado_em is null`;
  return a ?? null;
}
