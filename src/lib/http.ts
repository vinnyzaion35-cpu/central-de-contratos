import { cookies } from "next/headers";
import { Aviso } from "./aviso";
import { aparelhoDe, COOKIE, type Aparelho, type Papel } from "./acesso";

export { Aviso };
const erro = (status: number, mensagem: string) => Response.json({ erro: mensagem }, { status, headers: { "cache-control": "no-store" } });

export function conferirOrigem(req: Request) {
  const origem = req.headers.get("origin");
  if (req.method !== "GET" && (!origem || new URL(origem).host !== req.headers.get("host"))) throw new Aviso(403, "Pedido recusado.");
}
/** Envolve uma rota: confere origem e login, e nunca vaza detalhe de erro. */
export function rota<C>(papel: Papel | null, fn: (req: Request, ctx: C, ap: Aparelho) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      conferirOrigem(req);
      const ap = papel === null ? null : await aparelhoDe((await cookies()).get(COOKIE)?.value);
      if (papel !== null && !ap) return erro(401, "Digite o código para entrar.");
      if (papel === "admin" && ap!.papel !== "admin") return erro(403, "Só o administrador pode fazer isso.");
      const r = await fn(req, ctx, ap as Aparelho);
      return r instanceof Response ? r : Response.json(r ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof Aviso) return erro(e.status, e.message);
      console.error("erro na rota", new URL(req.url).pathname, e instanceof Error ? e.message : e);
      return erro(500, "Algo deu errado. Tente de novo.");
    }
  };
}
export async function corpo(req: Request): Promise<Record<string, unknown>> {
  if (Number(req.headers.get("content-length") ?? 0) > 10_000) throw new Aviso(413, "Pedido grande demais.");
  const v = await req.json().catch(() => null);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Aviso(400, "Pedido inválido.");
  return v as Record<string, unknown>;
}
