"use client";
import { useEffect, useState } from "react";
import { ITENS, NOMES, reais, type Preco, type Quantidades } from "@/lib/conta";
import { diaMes, hojeEm, horaTexto, mesDe } from "@/lib/datas";
import { mandar, pedir } from "./rede";

type Painel = {
  config: { nome: string; whatsapp: string; inicio: string } | null; precos: Preco[];
  historico: { data: string; antes: Quantidades | null; depois: Quantidades; quem: string; em: string }[];
  aparelhos: { id: string; papel: string; desde: string }[];
};
const q = (x: Quantidades) => ITENS.map((i) => x[i]).join(" / ");
const quando = (t: string) => { const d = new Date(t); return `${diaMes(hojeEm(d))} ${horaTexto(d)}`; };
const nome = (p: string) => (p === "admin" ? "Administrador" : "Restaurante");
const centavos = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/\./g, (m, i, s: string) => (s.includes(",") ? "" : m)).replace(",", ".")) * 100);

export default function Admin({ voltar }: { voltar: () => void }) {
  const [p, setP] = useState<Painel | null>(null), [msg, setMsg] = useState("");
  useEffect(() => { pedir<Painel>("/api/painel").then(setP).catch((e: Error) => setMsg(e.message)); }, []);
  const agir = async (dados: object, ok: string) => { setMsg("Salvando…"); try { setP(await mandar<Painel>("/api/painel", "POST", dados)); setMsg(ok); } catch (e) { setMsg((e as Error).message); } };
  return (
    <section className="v" id="admin"><div className="cab"><button onClick={voltar}>Voltar</button><h2>Administração</h2></div>
      <div className="corpo"><p role="status" className="erro">{msg}</p>
        {p && <>
          <h3>Contratante</h3>
          <form key={JSON.stringify(p.config)} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void agir({ acao: "config", nome: f.get("nome"), whatsapp: f.get("whatsapp"), inicio: f.get("inicio") }, "Contratante salvo."); }}>
            <label>Nome<input id="nome" name="nome" required maxLength={80} defaultValue={p.config?.nome} /></label>
            <label>WhatsApp com DDD<input id="whatsapp" name="whatsapp" inputMode="tel" required defaultValue={p.config?.whatsapp} /></label>
            <label>Usa o app desde<input id="inicio" name="inicio" type="date" required defaultValue={p.config?.inicio ?? hojeEm()} /></label><button className="largo forte">Salvar contratante</button></form>
          <h3>Preços</h3>
          <ul>{p.precos.map((x) => <li key={x.desde}><span>Desde {diaMes(x.desde)}/{x.desde.slice(0, 4)}</span><span>{ITENS.map((i) => reais(x[i])).join(" · ")}</span></li>)}</ul>
          <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void agir({ acao: "preco", desde: f.get("desde"), ...Object.fromEntries(ITENS.map((i) => [i, centavos(f.get(i))])) }, "Preço salvo. Planilhas já preparadas não mudam."); }}>
            <label>Vale a partir de<input id="desde" name="desde" type="date" required defaultValue={mesDe(hojeEm()) + "-01"} /></label>
            {ITENS.map((i) => <label key={i}>{NOMES[i]} (R$)<input id={"preco-" + i} name={i} inputMode="decimal" required /></label>)}<button className="largo forte">Salvar preço</button></form>
          <h3>Aparelhos com acesso</h3>
          <ul>{p.aparelhos.map((a) => <li key={a.id}><span>{nome(a.papel)}, desde {quando(a.desde)}</span><button onClick={() => agir({ acao: "revogar", id: a.id }, "Acesso retirado.")}>Tirar acesso</button></li>)}</ul>
          <h3>Últimas alterações</h3><p className="nota">Merenda / almoço / janta</p>
          <ul>{p.historico.map((h, i) => <li key={i}><span>Dia {diaMes(h.data)}: {h.antes ? `${q(h.antes)} → ` : ""}{q(h.depois)}</span><span>{nome(h.quem)}, {quando(h.em)}</span></li>)}</ul>
        </>}</div></section>
  );
}
