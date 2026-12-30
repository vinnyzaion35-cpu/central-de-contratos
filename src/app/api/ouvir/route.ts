import { Aviso, rota } from "@/lib/http";
import { transcrever } from "@/lib/transcrever";

export const maxDuration = 30;
const LIMITE = 3_000_000;
export const POST = rota("dona", async (req) => {
  if (Number(req.headers.get("content-length") ?? LIMITE + 1) > LIMITE) throw new Aviso(413, "Fala muito longa. Tente de novo.");
  const audio = await req.blob();
  if (!audio.size || audio.size > LIMITE) throw new Aviso(400, "Não ouvi nada. Tente de novo.");
  return { texto: await transcrever(new Blob([audio], { type: req.headers.get("content-type") ?? "" })) };
});
