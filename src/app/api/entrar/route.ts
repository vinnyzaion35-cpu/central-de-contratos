import { cookies } from "next/headers";
import { COOKIE, DURACAO, entrar } from "@/lib/acesso";
import { Aviso, corpo, rota } from "@/lib/http";

export const POST = rota(null, async (req) => {
  const { codigo } = await corpo(req);
  if (typeof codigo !== "string" || codigo.length > 200) throw new Aviso(400, "Código inválido.");
  const r = await entrar(codigo, req.headers.get("x-real-ip") ?? "local");
  if (r === "espere") throw new Aviso(429, "Muitas tentativas. Espere 15 minutos.");
  if (r === "errado") throw new Aviso(401, "Código errado. Confira e tente de novo.");
  (await cookies()).set(COOKIE, r.chave, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DURACAO });
  return { papel: r.papel };
});
