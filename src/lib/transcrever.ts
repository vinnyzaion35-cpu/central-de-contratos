import { Aviso } from "./aviso";

const EXT: Record<string, string> = { "audio/mp4": "m4a", "audio/webm": "webm", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" };
/** Qualquer serviço compatível com /audio/transcriptions. O áudio não é guardado. */
export async function transcrever(audio: Blob): Promise<string> {
  const chave = process.env.TRANSCRICAO_CHAVE;
  const url = process.env.TRANSCRICAO_URL || "https://api.groq.com/openai/v1/audio/transcriptions";
  const modelo = process.env.TRANSCRICAO_MODELO || "whisper-large-v3-turbo";
  if (!chave) throw new Aviso(503, "O microfone ainda não foi configurado. Use os botões de mais e menos.");
  const tipo = audio.type.split(";")[0]!.replace("audio/x-m4a", "audio/mp4");
  const ext = EXT[tipo];
  if (!ext) throw new Aviso(415, "Áudio não aceito.");
  const f = new FormData();
  f.set("file", new File([audio], `fala.${ext}`, { type: tipo }));
  f.set("model", modelo);
  f.set("language", "pt");
  f.set("temperature", "0");
  f.set("prompt", "Contagem de refeições: merenda, almoços e jantas. Hoje, ontem, dia 12.");
  let r: Response;
  try { r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${chave}` }, body: f, signal: AbortSignal.timeout(20_000) }); }
  catch (e) { console.error("transcrição sem resposta", (e as Error).name); throw new Aviso(503, "Não consegui ouvir agora. Tente de novo."); }
  if (!r.ok) { console.error("transcrição recusada", r.status); throw new Aviso(503, "Não consegui ouvir agora. Tente de novo."); }
  const j = (await r.json().catch(() => null)) as { text?: unknown } | null;
  return typeof j?.text === "string" ? j.text.trim().slice(0, 500) : "";
}
