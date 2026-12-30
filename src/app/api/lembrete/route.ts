import { corpo, rota } from "@/lib/http";
import { assinar } from "@/lib/lembrete";

export const POST = rota("dona", async (req, _ctx, ap) => assinar(await corpo(req), ap.id));
