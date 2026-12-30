import { marcarEnviado } from "@/lib/dados";
import { rota } from "@/lib/http";

export const POST = rota<{ params: Promise<{ id: string }> }>("dona", async (_req, { params }) => marcarEnviado((await params).id));
