import { salvarDia } from "@/lib/dados";
import { corpo, rota } from "@/lib/http";

export const PUT = rota<{ params: Promise<{ data: string }> }>("dona", async (req, { params }, ap) => salvarDia((await params).data, await corpo(req), ap.id));
