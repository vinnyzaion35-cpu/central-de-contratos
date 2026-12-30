import { painel, revogar, salvarConfig, salvarPreco } from "@/lib/dados";
import { Aviso, corpo, rota } from "@/lib/http";

export const GET = rota("admin", painel);
export const POST = rota("admin", async (req) => {
  const v = await corpo(req);
  if (v.acao === "config") await salvarConfig(v);
  else if (v.acao === "preco") await salvarPreco(v);
  else if (v.acao === "revogar") await revogar(v.id);
  else throw new Aviso(400, "Ação inválida.");
  return painel();
});
