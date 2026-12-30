import { createHash, randomBytes } from "node:crypto";
import { banco } from "./banco";
import { diasFaltando, ITENS, MAXIMO, NOMES, reais, resumir, type Dia, type Preco, type Quantidades, type Resumo } from "./conta";
import { dataValida, hojeEm, horaTexto, mesAnterior, mesDe, mesSeguinte, nomeMes, somarDias, ultimoDia } from "./datas";
import { Aviso } from "./aviso";

export type Config = { nome: string; whatsapp: string; inicio: string };
export type Estado = {
  papel: "dona" | "admin"; hoje: string; config: { nome: string; inicio: string } | null; dias: Dia[]; precos: Preco[];
  /** Mês fechado mais antigo que ainda não foi enviado. */
  paraEnviar: string | null; chaveAviso: string | null;
};

export async function lerConfig(): Promise<Config | null> {
  const [c] = await banco()<Config[]>`select contratante_nome as nome, contratante_whatsapp as whatsapp, inicio from caderno.config`;
  return c ?? null;
}
const lerPrecos = () => banco()<Preco[]>`select desde, merenda, almoco, janta from caderno.precos order by desde`;
async function lerDias(de: string, ate: string): Promise<Dia[]> {
  const l = await banco()<(Quantidades & { data: string; em: Date })[]>`
    select data, merenda, almoco, janta, confirmado_em as em from caderno.dias where data between ${de} and ${ate} order by data`;
  return l.map(({ em, ...d }) => ({ ...d, hora: horaTexto(em) }));
}
async function mesParaEnviar(inicio: string, hoje: string) {
  const enviados = new Set((await banco()<{ mes: string }[]>`select distinct mes from caderno.envios where enviado_em is not null`).map((e) => e.mes));
  for (let m = mesDe(inicio); m < mesDe(hoje); m = mesSeguinte(m)) if (!enviados.has(m)) return m;
  return null;
}
export async function estado(papel: "dona" | "admin", agora = new Date()): Promise<Estado> {
  const hoje = hojeEm(agora);
  const [config, precos] = await Promise.all([lerConfig(), lerPrecos()]);
  const paraEnviar = config ? await mesParaEnviar(config.inicio, hoje) : null;
  const anterior = mesAnterior(mesDe(hoje));
  const primeiro = paraEnviar && paraEnviar < anterior ? paraEnviar : anterior;
  return {
    papel, hoje, precos: [...precos], paraEnviar, dias: await lerDias(primeiro + "-01", hoje),
    config: config && { nome: config.nome, inicio: config.inicio }, chaveAviso: process.env.VAPID_PUBLICA ?? null,
  };
}

const inteiro = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
export async function salvarDia(data: unknown, v: Record<string, unknown>, aparelhoId: string, agora = new Date()): Promise<Dia> {
  if (!dataValida(data)) throw new Aviso(400, "Data inválida.");
  if (data > hojeEm(agora)) throw new Aviso(400, "Esse dia ainda não chegou.");
  if (!ITENS.every((i) => inteiro(v[i], MAXIMO))) throw new Aviso(400, "Quantidade inválida.");
  const q: Quantidades = { merenda: v.merenda as number, almoco: v.almoco as number, janta: v.janta as number };
  return banco().begin(async (t) => {
    await t`select pg_advisory_xact_lock(hashtext(${"dia " + data}))`;
    const [antes] = await t<Quantidades[]>`select merenda, almoco, janta from caderno.dias where data = ${data}`;
    const igual = antes && ITENS.every((i) => antes[i] === q[i]);
    const [novo] = await t<{ em: Date }[]>`
      insert into caderno.dias (data, merenda, almoco, janta) values (${data}, ${q.merenda}, ${q.almoco}, ${q.janta})
      on conflict (data) do update set merenda = excluded.merenda, almoco = excluded.almoco, janta = excluded.janta, confirmado_em = now()
      returning confirmado_em as em`;
    if (!igual) await t`insert into caderno.historico (data, antes, depois, aparelho_id) values (${data}, ${antes ? t.json({ ...antes }) : null}, ${t.json(q)}, ${aparelhoId})`;
    return { data, ...q, hora: horaTexto(novo!.em) };
  });
}

export type Envio = { id: string; ficha: string; versao: number; enviado: boolean; resumo: Resumo };
/** Congela o mês. Se nada mudou desde a última versão, devolve a mesma. */
export async function prepararEnvio(mes: string, agora = new Date()): Promise<Envio> {
  const hoje = hojeEm(agora);
  if (mes >= mesDe(hoje)) throw new Aviso(400, "Esse mês ainda não terminou.");
  const [config, precos] = await Promise.all([lerConfig(), lerPrecos()]);
  if (!config || !precos.length) throw new Aviso(409, "Falta o administrador configurar o contratante e os preços.");
  if (mes < mesDe(config.inicio)) throw new Aviso(400, "Esse mês é de antes do início do app.");
  return banco().begin(async (t) => {
    await t`select pg_advisory_xact_lock(hashtext(${"envio " + mes}))`;
    const dias = await t<Dia[]>`select data, merenda, almoco, janta from caderno.dias where data between ${mes + "-01"} and ${ultimoDia(mes)}`;
    const inicio = config.inicio > mes + "-01" ? config.inicio : mes + "-01";
    if (diasFaltando(dias.map((d) => d.data), inicio, ultimoDia(mes)).length) throw new Aviso(409, "Ainda tem dia sem anotar.");
    const usados = dias.filter((d) => d.data >= inicio);
    if (usados.some((d) => !precos.some((p) => p.desde <= d.data))) throw new Aviso(409, "Falta o preço de alguns dias. Fale com o administrador.");
    const resumo = resumir(mes, usados, precos);
    const marca = createHash("sha256").update(JSON.stringify(resumo)).digest("hex");
    const [ultimo] = await t<{ id: string; ficha: string; versao: number; marca: string; enviado: boolean }[]>`
      select id::text, ficha, versao, marca, enviado_em is not null as enviado from caderno.envios where mes = ${mes} order by versao desc limit 1`;
    if (ultimo?.marca === marca) return { id: ultimo.id, ficha: ultimo.ficha, versao: ultimo.versao, enviado: ultimo.enviado, resumo };
    const ficha = randomBytes(24).toString("base64url");
    const versao = (ultimo?.versao ?? 0) + 1;
    const [novo] = await t<{ id: string }[]>`
      insert into caderno.envios (mes, versao, ficha, marca, conteudo) values (${mes}, ${versao}, ${ficha}, ${marca}, ${t.json(resumo)}) returning id::text`;
    return { id: novo!.id, ficha, versao, enviado: false, resumo };
  });
}
export async function marcarEnviado(id: string) {
  if (!/^\d{1,15}$/.test(id)) throw new Aviso(400, "Envio inválido.");
  const r = await banco()`update caderno.envios set enviado_em = coalesce(enviado_em, now()) where id = ${id}`;
  if (!r.count) throw new Aviso(404, "Envio não encontrado.");
}
export async function envioPorFicha(ficha: string) {
  if (!/^[\w-]{32}$/.test(ficha)) return null;
  const [e] = await banco()<{ conteudo: Resumo; versao: number }[]>`select conteudo, versao from caderno.envios where ficha = ${ficha}`;
  return e ?? null;
}
export function linkWhatsApp(whatsapp: string, e: Envio, site: string) {
  const mes = `${nomeMes(e.resumo.mes)} de ${e.resumo.mes.slice(0, 4)}`;
  const texto = [
    `Olá! Segue a planilha de refeições de ${mes}${e.versao > 1 ? ` (corrigida, versão ${e.versao})` : ""}.`, "",
    ...ITENS.map((i) => `${NOMES[i]}: ${e.resumo.quantidades[i]} = ${reais(e.resumo.valores[i])}`),
    `*Total: ${reais(e.resumo.total)}*`, "", `Baixar a planilha: ${site}/planilha/${e.ficha}`,
  ].join("\n");
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(texto)}`;
}

export async function painel() {
  const sql = banco();
  const [config, precos, historico, aparelhos] = await Promise.all([
    lerConfig(), lerPrecos(),
    sql<{ data: string; antes: Quantidades | null; depois: Quantidades; quem: string; em: string }[]>`
      select h.data, h.antes, h.depois, coalesce(a.papel, '') as quem, h.em::text as em
      from caderno.historico h left join caderno.aparelhos a on a.id = h.aparelho_id order by h.em desc limit 60`,
    sql<{ id: string; papel: string; desde: string }[]>`
      select id::text, papel, criado_em::text as desde from caderno.aparelhos where revogado_em is null order by criado_em desc`,
  ]);
  return { config, precos: [...precos], historico: [...historico], aparelhos: [...aparelhos] };
}
export async function salvarConfig(v: Record<string, unknown>, agora = new Date()) {
  const nome = typeof v.nome === "string" ? v.nome.trim() : "";
  let zap = typeof v.whatsapp === "string" ? v.whatsapp.replace(/\D/g, "") : "";
  if (zap.length === 10 || zap.length === 11) zap = "55" + zap;
  if (!nome || nome.length > 80) throw new Aviso(400, "Escreva o nome do contratante.");
  if (!/^55\d{10,11}$/.test(zap)) throw new Aviso(400, "WhatsApp inválido. Use DDD e número.");
  if (!dataValida(v.inicio) || v.inicio > hojeEm(agora) || v.inicio < somarDias(hojeEm(agora), -400)) throw new Aviso(400, "Data de início inválida.");
  await banco()`
    insert into caderno.config (contratante_nome, contratante_whatsapp, inicio) values (${nome}, ${zap}, ${v.inicio})
    on conflict (id) do update set contratante_nome = excluded.contratante_nome, contratante_whatsapp = excluded.contratante_whatsapp, inicio = excluded.inicio`;
}
export async function salvarPreco(v: Record<string, unknown>) {
  if (!dataValida(v.desde)) throw new Aviso(400, "Data inválida.");
  if (!ITENS.every((i) => inteiro(v[i], 1_000_000))) throw new Aviso(400, "Preço inválido.");
  await banco()`
    insert into caderno.precos (desde, merenda, almoco, janta) values (${v.desde}, ${v.merenda as number}, ${v.almoco as number}, ${v.janta as number})
    on conflict (desde) do update set merenda = excluded.merenda, almoco = excluded.almoco, janta = excluded.janta`;
}
export async function revogar(id: unknown) {
  if (typeof id !== "string" || !/^\d{1,15}$/.test(id)) throw new Aviso(400, "Aparelho inválido.");
  await banco()`update caderno.aparelhos set revogado_em = now() where id = ${id} and revogado_em is null`;
  await banco()`delete from caderno.lembretes where aparelho_id = ${id}`;
}
