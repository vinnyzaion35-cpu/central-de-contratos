import { sendNotification } from "web-push";
import { banco } from "./banco";
import { hojeEm } from "./datas";
import { Aviso } from "./aviso";

const PERMITIDOS = [".push.apple.com", "fcm.googleapis.com", ".push.services.mozilla.com"];
export async function assinar(v: Record<string, unknown>, aparelhoId: string) {
  const k = v.keys as { p256dh?: unknown; auth?: unknown } | undefined;
  if (typeof v.endpoint !== "string" || v.endpoint.length > 1000 || typeof k?.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 200 || k.auth.length > 100)
    throw new Aviso(400, "Aviso inválido.");
  const u = URL.canParse(v.endpoint) ? new URL(v.endpoint) : null;
  if (u?.protocol !== "https:" || !PERMITIDOS.some((p) => (p[0] === "." ? u.hostname.endsWith(p) : u.hostname === p))) throw new Aviso(400, "Aviso inválido.");
  await banco()`insert into caderno.lembretes (endereco, p256dh, auth, aparelho_id) values (${v.endpoint}, ${k.p256dh}, ${k.auth}, ${aparelhoId})
    on conflict (endereco) do update set p256dh = excluded.p256dh, auth = excluded.auth, aparelho_id = excluded.aparelho_id`;
}
/** Avisa só se hoje ainda não foi confirmado. Devolve quantos avisos saíram. */
export async function lembrar(agora = new Date(), enviar: typeof sendNotification = sendNotification) {
  const { VAPID_PUBLICA, VAPID_PRIVADA, VAPID_CONTATO } = process.env;
  if (!VAPID_PUBLICA || !VAPID_PRIVADA || !VAPID_CONTATO) { console.warn("lembrete: VAPID não configurado"); return 0; }
  const sql = banco();
  const [feito] = await sql`select 1 from caderno.dias where data = ${hojeEm(agora)}`;
  if (feito) return 0;
  let n = 0;
  for (const l of await sql<{ endereco: string; p256dh: string; auth: string }[]>`select endereco, p256dh, auth from caderno.lembretes`) {
    try {
      await enviar({ endpoint: l.endereco, keys: { p256dh: l.p256dh, auth: l.auth } }, JSON.stringify({ titulo: "Falta anotar hoje", texto: "Toque aqui e fale quantas refeições foram." }),
        { TTL: 3 * 3600, timeout: 10_000, vapidDetails: { subject: VAPID_CONTATO, publicKey: VAPID_PUBLICA, privateKey: VAPID_PRIVADA } });
      n++;
    } catch (e) {
      const s = (e as { statusCode?: number }).statusCode;
      if (s === 404 || s === 410) await sql`delete from caderno.lembretes where endereco = ${l.endereco}`;
      else console.error("lembrete falhou", s ?? (e as Error).message);
    }
  }
  return n;
}
