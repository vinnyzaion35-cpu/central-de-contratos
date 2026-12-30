import { cookies } from "next/headers";
import { COOKIE, DURACAO } from "@/lib/acesso";
import { estado } from "@/lib/dados";
import { rota } from "@/lib/http";

export const GET = rota("dona", async (_req, _ctx, ap) => {
  const r = await estado(ap.papel);
  // Renova o acesso a cada uso, para ela nunca precisar digitar o código de novo.
  const c = await cookies();
  c.set(COOKIE, c.get(COOKIE)!.value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DURACAO });
  return r;
});
