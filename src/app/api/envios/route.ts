import { mesValido } from "@/lib/datas";
import { lerConfig, linkWhatsApp, prepararEnvio } from "@/lib/dados";
import { Aviso, corpo, rota } from "@/lib/http";

export const POST = rota("dona", async (req) => {
  const { mes } = await corpo(req);
  if (!mesValido(mes)) throw new Aviso(400, "Mês inválido.");
  const e = await prepararEnvio(mes);
  const config = await lerConfig();
  return { id: e.id, enviado: e.enviado, versao: e.versao, link: linkWhatsApp(config!.whatsapp, e, new URL(req.headers.get("origin")!).origin) };
});
