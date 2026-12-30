export type Gravacao = { parar(): void; cancelar(): void; fim: Promise<Blob | null> };
const SILENCIO = 1700, SEM_FALA = 7000, MAXIMO = 15000;

/** Grava até ela parar de falar, tocar em "Pronto" ou dar 15 segundos. */
export async function gravar(aoMedir: (volume: number) => void): Promise<Gravacao> {
  const som = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const tipo = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  let ctx: AudioContext | null = null;
  try {
    const rec = new MediaRecorder(som, { ...(tipo && { mimeType: tipo }), audioBitsPerSecond: 48_000 });
    ctx = new AudioContext();
    void ctx.resume();
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(som).connect(an);
    const buf = new Float32Array(an.fftSize);
    const partes: Blob[] = [];
    const inicio = performance.now();
    let cancelado = false, falou = false, ultimaFala = inicio, ruido = 0.02;
    const relogio = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      const v = Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length);
      const t = performance.now();
      // Os primeiros instantes medem o barulho da cozinha; fala é o que passa bem dele.
      if (t - inicio < 350) ruido = Math.min(0.06, Math.max(0.008, v));
      else if (v > ruido * 2.2) { falou = true; ultimaFala = t; }
      aoMedir(Math.min(1, v * 7));
      if ((falou && t - ultimaFala > SILENCIO) || (!falou && t - inicio > SEM_FALA) || t - inicio > MAXIMO) parar();
    }, 80);
    const parar = () => { if (rec.state !== "inactive") rec.stop(); };
    const fim = new Promise<Blob | null>((ok) => {
      const fechar = () => { clearInterval(relogio); som.getTracks().forEach((t) => t.stop()); void ctx?.close(); };
      rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
      rec.onstop = () => { fechar(); ok(cancelado || !partes.length ? null : new Blob(partes, { type: rec.mimeType || tipo || "audio/mp4" })); };
      rec.onerror = () => { fechar(); ok(null); };
    });
    rec.start();
    return { parar, cancelar: () => { cancelado = true; parar(); }, fim };
  } catch (e) {
    som.getTracks().forEach((t) => t.stop());
    void ctx?.close();
    throw e;
  }
}
/** O iPhone só deixa o app falar se a voz for usada dentro de um toque. */
export function liberarVoz() { try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch { /* sem voz */ } }
export function falar(t: string) {
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = "pt-BR"; speechSynthesis.speak(u); } catch { /* sem voz */ }
}
