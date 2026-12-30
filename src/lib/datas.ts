/** Datas são sempre texto "AAAA-MM-DD" no horário de Brasília. */
const FUSO = "America/Sao_Paulo";
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export const hojeEm = (agora = new Date()) => fmt.format(agora);
export const horaTexto = (agora = new Date()) => fmtHora.format(agora);
export const horaEm = (agora = new Date()) => Number(horaTexto(agora).slice(0, 2));
const utc = (data: string) => new Date(data + "T00:00:00Z");

export function dataValida(v: unknown): v is string {
  if (typeof v !== "string" || !/^20\d\d-\d\d-\d\d$/.test(v)) return false;
  const d = utc(v);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export const mesValido = (v: unknown): v is string => typeof v === "string" && dataValida(v + "-01");
export function somarDias(data: string, n: number) {
  const d = utc(data);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const mesDe = (data: string) => data.slice(0, 7);
export const mesAnterior = (mes: string) => mesDe(somarDias(mes + "-01", -1));
export const mesSeguinte = (mes: string) => mesDe(somarDias(mes + "-01", 31));
export const ultimoDia = (mes: string) => somarDias(mesSeguinte(mes) + "-01", -1);
/** Lista de datas de `de` até `ate`, incluindo as duas pontas. */
export function intervalo(de: string, ate: string) {
  const r: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) r.push(d);
  return r;
}
export const diaDaSemana = (data: string) => SEMANA[utc(data).getUTCDay()]!;
export const nomeMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1]!;
export const diaMes = (data: string) => data.slice(8, 10) + "/" + data.slice(5, 7);
export function nomeDia(data: string, hoje: string) {
  if (data === hoje) return "Hoje";
  if (data === somarDias(hoje, -1)) return "Ontem";
  const s = diaDaSemana(data);
  return `${s[0]!.toUpperCase()}${s.slice(1)}, dia ${Number(data.slice(8))}`;
}
