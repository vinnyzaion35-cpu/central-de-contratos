"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { diasFaltando, ITENS, MAXIMO, NOMES, precoEm, reais, resumir, valorDoDia, ZERO, type Dia, type Quantidades } from "@/lib/conta";
import { diaDaSemana, diaMes, hojeEm, horaEm, horaTexto, intervalo, mesAnterior, mesDe, mesSeguinte, nomeDia, nomeMes, somarDias, ultimoDia } from "@/lib/datas";
import type { Estado } from "@/lib/dados";
import { aplicar, ler } from "@/lib/fala";
import Admin from "./Admin";
import { falar, gravar, liberarVoz, type Gravacao } from "./gravador";
import { Falha, guardado, guardar, mandar, pedir, type Mapa } from "./rede";

type Tela =
  | { t: "abrindo" } | { t: "entrar" } | { t: "home" } | { t: "ouvir"; base: string | null; pensando: boolean }
  | { t: "qualDia"; texto: string } | { t: "feito"; data: string; q: Quantidades; salvando?: boolean; aviso?: string }
  | { t: "certo"; data: string; q: Quantidades; guardado: boolean } | { t: "nao"; titulo: string; texto: string; base: string | null }
  | { t: "mes"; mes: string } | { t: "plan"; mes: string } | { t: "admin" };
type Pronto = { id: string; enviado: boolean; link: string };
const limpo = (q: Quantidades): Quantidades => ({ merenda: q.merenda, almoco: q.almoco, janta: q.janta });
const maiuscula = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export default function App() {
  const [tela, setTela] = useState<Tela>({ t: "abrindo" });
  const [est, setEst] = useState<Estado | null>(null);
  const [fila, setFila] = useState<Mapa>({}); // confirmados aqui, ainda sem chegar ao servidor
  const [rascunho, setRascunho] = useState<Mapa>({}); // falados, ainda sem confirmar
  const [rede, setRede] = useState("");
  const [hoje, setHoje] = useState(() => hojeEm());
  const [lembrete, setLembrete] = useState<"sim" | "nao" | "erro">("nao");
  const filaRef = useRef<Mapa>({});
  const vez = useRef<Promise<unknown>>(Promise.resolve());

  const mudarFila = useCallback((f: Mapa) => { filaRef.current = f; setFila(f); return guardar("fila", f); }, []);
  const mudarRascunho = useCallback((data: string, q: Quantidades | null) => setRascunho((r) => {
    const n = { ...r };
    if (q) n[data] = q; else delete n[data];
    guardar("rascunho", n);
    return n;
  }), []);
  const tratar = useCallback((e: unknown) => {
    const f = e instanceof Falha ? e : new Falha(500, "Algo deu errado. Tente de novo.");
    if (f.status === 401) setTela({ t: "entrar" });
    return f;
  }, []);

  /** Um envio por vez, para uma correção nunca ser atropelada pela anterior. */
  const enviarDia = useCallback((data: string, q: Quantidades) => {
    const p = vez.current.then(async () => {
      const d = await mandar<Dia>(`/api/dias/${data}`, "PUT", q);
      setEst((s) => { if (!s) return s; const n = { ...s, dias: [...s.dias.filter((x) => x.data !== data), d] }; guardar("estado", n); return n; });
      const f = filaRef.current;
      if (f[data] && ITENS.every((i) => f[data]![i] === q[i])) { const n = { ...f }; delete n[data]; mudarFila(n); }
    });
    vez.current = p.catch(() => {});
    return p;
  }, [mudarFila]);

  const atualizar = useCallback(async () => {
    setHoje(hojeEm());
    try {
      for (const [data, q] of Object.entries(filaRef.current)) {
        try { await enviarDia(data, q); } catch (x) {
          if (!(x instanceof Falha) || x.status !== 400) throw x;
          // Recusado pelo servidor: volta a ficar pendente, para não travar os outros dias.
          const n = { ...filaRef.current };
          delete n[data];
          mudarFila(n);
          mudarRascunho(data, q);
        }
      }
      const e = await pedir<Estado>("/api/estado");
      guardar("estado", e);
      setEst(e);
      setRede("");
      setTela((t) => (t.t === "abrindo" || t.t === "entrar" ? { t: "home" } : t));
    } catch (x) {
      const f = tratar(x);
      if (f.status === 401) return;
      setRede(f.status === 0 ? "Sem internet. O que você anotar fica guardado no celular." : f.message);
      setTela((t) => (t.t === "abrindo" ? { t: "home" } : t));
    }
  }, [enviarDia, tratar, mudarFila, mudarRascunho]);

  useEffect(() => {
    filaRef.current = guardado<Mapa>("fila", {});
    setFila(filaRef.current);
    setRascunho(guardado<Mapa>("rascunho", {}));
    setEst(guardado<Estado | null>("estado", null));
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (!("Notification" in window) || !("PushManager" in window) || Notification.permission !== "default") setLembrete("sim");
    void atualizar();
    const voltar = () => { if (document.visibilityState === "visible") void atualizar(); };
    const relogio = setInterval(() => setHoje(hojeEm()), 60_000);
    document.addEventListener("visibilitychange", voltar);
    addEventListener("online", voltar);
    return () => { clearInterval(relogio); document.removeEventListener("visibilitychange", voltar); removeEventListener("online", voltar); };
  }, [atualizar]);

  const dias = useMemo(() => {
    const m = new Map<string, Dia>((est?.dias ?? []).map((d) => [d.data, d]));
    for (const [data, q] of Object.entries(fila)) m.set(data, { data, ...q });
    return m;
  }, [est, fila]);
  const precos = est?.precos ?? [];
  const config = est?.config ?? null;
  const faltas = config ? diasFaltando(dias.keys(), config.inicio > mesAnterior(mesDe(hoje)) + "-01" ? config.inicio : mesAnterior(mesDe(hoje)) + "-01", somarDias(hoje, -1)) : [];

  function entender(texto: string, base: string | null, perguntar = true) {
    const l = ler(texto, hoje);
    if (!l.ok) {
      const titulo = l.motivo === "data" ? "Esse dia não existe" : l.motivo === "exagero" ? "Número grande demais" : "Não entendi";
      return setTela({ t: "nao", titulo, texto: texto ? `Ouvi: “${texto}”. Nada foi anotado.` : "Não ouvi nada. Fale mais perto do celular.", base });
    }
    if (!l.data && !base && perguntar && horaEm() < 4) return setTela({ t: "qualDia", texto });
    const data = l.data ?? base ?? hoje;
    const q = aplicar(rascunho[data] ?? dias.get(data), l);
    mudarRascunho(data, q);
    setTela({ t: "feito", data, q });
    falar(`${nomeDia(data, hoje)}: ${ITENS.map((i) => `${NOMES[i]} ${q[i]}`).join(", ")}. Foi isso?`);
  }
  async function confirmar(data: string, q: Quantidades) {
    if (navigator.vibrate) navigator.vibrate(120);
    setTela({ t: "feito", data, q, salvando: true });
    const noCelular = mudarFila({ ...filaRef.current, [data]: limpo(q) });
    try {
      await enviarDia(data, limpo(q));
      setRede("");
      mudarRascunho(data, null);
      falar("Cadastrado!");
      setTela({ t: "certo", data, q, guardado: false });
      void atualizar();
    } catch (x) {
      const f = tratar(x);
      if (f.status === 401) return;
      if ((f.status === 0 || f.status >= 500) && noCelular) {
        mudarRascunho(data, null);
        falar("Guardado no celular.");
        return setTela({ t: "certo", data, q, guardado: true });
      }
      const n = { ...filaRef.current };
      delete n[data];
      mudarFila(n);
      setTela({ t: "feito", data, q, aviso: f.status === 0 ? "Não consegui guardar. Confira a internet e tente de novo." : f.message });
    }
  }
  async function ligarLembrete() {
    try {
      if ((await Notification.requestPermission()) !== "granted") return setLembrete("sim");
      const r = await navigator.serviceWorker.ready;
      const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: est!.chaveAviso! });
      await mandar("/api/lembrete", "POST", s.toJSON());
      setLembrete("sim");
    } catch { setLembrete("erro"); }
  }
  const abrirDia = (data: string) => setTela({ t: "feito", data, q: limpo(rascunho[data] ?? dias.get(data) ?? ZERO) });
  const ouvir = (base: string | null) => { liberarVoz(); setTela({ t: "ouvir", base, pensando: false }); };
  const home = () => setTela({ t: "home" });

  const deHoje = dias.get(hoje), pendente = rascunho[hoje], ultima = faltas.at(-1);
  const mostra = pendente ?? deHoje;
  const hora = deHoje?.hora;
  const enviar = est?.paraEnviar && est.paraEnviar < mesDe(hoje) ? est.paraEnviar : null;

  return (
    <main id="app">
      {tela.t === "abrindo" && <section className="v" id="ops"><h2>Abrindo…</h2></section>}
      {tela.t === "entrar" && <Entrar pronto={atualizar} />}
      {tela.t === "admin" && <Admin voltar={() => { void atualizar(); home(); }} />}
      {tela.t === "home" && (
        <section className="v" id="home">
          <div className="top"><img src="/img/logo.jpg" width={1100} height={772} alt="Restaurante Explosão do Sabor" /><h1>{maiuscula(diaDaSemana(hoje))},<br />{Number(hoje.slice(8))} de {nomeMes(mesDe(hoje))}</h1></div>
          {rede && <p className="rede" role="status">{rede}</p>}
          <div className="cena">
            {enviar && <div className="falta envio"><span>Falta enviar a planilha de {nomeMes(enviar)}</span><button onClick={() => setTela({ t: "plan", mes: enviar })}>Enviar</button></div>}
            {ultima && <div className="falta"><span>{faltas.length > 1 ? `${faltas.length} dias sem anotar. O último: ${nomeDia(ultima, hoje).toLowerCase()}` : `${nomeDia(ultima, hoje)} ficou sem anotar`}</span><button onClick={() => ouvir(ultima)}>Anotar</button></div>}
            <div className="meio">
              <button id="mic" className={deHoje && !pendente ? "ok" : ""} onClick={() => (pendente ? abrirDia(hoje) : ouvir(null))}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{deHoje && !pendente ? <path d="M4 12.5l5.2 5.2L20 7" /> : <><rect x="8.5" y="2" width="7" height="12" rx="3.5" fill="#fff" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8.5 22h7" /></>}</svg>
                {pendente ? <span>Confirme<br />o de hoje</span> : deHoje ? <><span>Hoje está<br />{fila[hoje] ? "no celular" : "cadastrado"}</span><small>Toque para mudar</small></> : <span>Toque<br />e fale</span>}
              </button>
            </div>
          </div>
          <div className="hoje">
            <h2>{pendente ? "Hoje, falta confirmar" : deHoje ? (hora ? `Hoje, cadastrado às ${hora}` : "Hoje, guardado no celular") : "Hoje ainda não tem nada"}</h2>
            <div className="tres">{ITENS.map((i) => <div key={i}><b>{mostra ? mostra[i] : "–"}</b>{NOMES[i]}</div>)}</div>
            {est?.chaveAviso && lembrete !== "sim" && deHoje && <button className="largo claro" style={{ marginBottom: 10 }} onClick={ligarLembrete}>{lembrete === "erro" ? "Não deu. Tentar o lembrete de novo" : "Me lembrar às 9 da noite"}</button>}
            <button className="largo claro" onClick={() => setTela({ t: "mes", mes: mesDe(hoje) })}>Ver o mês</button>
            {est?.papel === "admin" && <button className="link" onClick={() => setTela({ t: "admin" })}>Administração</button>}
          </div>
        </section>
      )}
      {tela.t === "ouvir" && <Ouvir titulo={tela.base ? `Fale de ${nomeDia(tela.base, hoje).toLowerCase()}` : "Pode falar"} cancelar={home}
        pronto={(texto) => entender(texto, tela.base)} falha={(texto, status) => (status === 401 ? setTela({ t: "entrar" }) : setTela({ t: "nao", titulo: "Não consegui ouvir", texto, base: tela.base }))} />}
      {tela.t === "qualDia" && (
        <section className="v" id="ops"><h2>Já passou da meia-noite. É de que dia?</h2>
          <button className="largo forte" onClick={() => entender(tela.texto, somarDias(hoje, -1), false)}>De ontem, {diaDaSemana(somarDias(hoje, -1))}</button>
          <button className="largo claro" onClick={() => entender(tela.texto, hoje, false)}>De hoje, {diaDaSemana(hoje)}</button></section>
      )}
      {tela.t === "nao" && (
        <section className="v" id="ops" role="alert"><h2>{tela.titulo}</h2><p>{tela.texto}</p>
          <button className="largo forte" onClick={() => ouvir(tela.base)}>Falar de novo</button>
          <button className="largo claro" onClick={() => abrirDia(tela.base ?? hoje)}>Colocar com o dedo</button><button className="link" onClick={home}>Voltar ao início</button></section>
      )}
      {tela.t === "feito" && (
        <section className="v" id="feito">
          <div className="faixa"><h2>Foi isso?</h2><p>{nomeDia(tela.data, hoje)}</p></div>
          <div className="linhas">{ITENS.map((i) => {
            const muda = (n: number) => { const q = { ...tela.q, [i]: Math.min(MAXIMO, Math.max(0, tela.q[i] + n)) }; mudarRascunho(tela.data, q); setTela({ t: "feito", data: tela.data, q }); };
            return <div className="lin" key={i}><strong>{NOMES[i]}</strong><button disabled={tela.salvando} aria-label={`Tirar ${NOMES[i]}`} onClick={() => muda(-1)}>−</button><b aria-live="polite">{tela.q[i]}</b><button disabled={tela.salvando} aria-label={`Pôr mais ${NOMES[i]}`} onClick={() => muda(1)}>+</button></div>;
          })}</div>
          <div className="pe">
            {tela.aviso && <p className="erro" role="alert">{tela.aviso}</p>}
            {precoEm(precos, tela.data) && <div className="tot"><span>Total do dia</span><b>{reais(valorDoDia(tela.q, precoEm(precos, tela.data)))}</b></div>}
            <button className="largo forte" disabled={tela.salvando} onClick={() => confirmar(tela.data, tela.q)}>{tela.salvando ? "Cadastrando…" : "Sim, cadastrar"}</button>
            <button className="largo claro" disabled={tela.salvando} onClick={() => { mudarRascunho(tela.data, null); ouvir(tela.data === hoje ? null : tela.data); }}>Falar de novo</button>
            <button className="link" disabled={tela.salvando} onClick={() => { mudarRascunho(tela.data, null); home(); }}>Não mudar nada</button>
          </div>
        </section>
      )}
      {tela.t === "certo" && <Certo key={tela.data} titulo={tela.guardado ? "Guardado no celular" : "Cadastrado!"} quanto={ITENS.map((i) => `${NOMES[i]} ${tela.q[i]}`).join(" · ")}
        quando={tela.guardado ? "Vai salvar quando a internet voltar." : `${nomeDia(tela.data, hoje)}, às ${dias.get(tela.data)?.hora ?? horaTexto()}. Já está salvo.`} espera={tela.guardado} fim={home} />}
      {tela.t === "mes" && (() => {
        const m = tela.mes, r = resumir(m, [...dias.values()], precos), primeiro = config && config.inicio > m + "-01" ? config.inicio : m + "-01";
        const fim = m === mesDe(hoje) ? hoje : ultimoDia(m), anterior = mesAnterior(m);
        const temAntes = mesAnterior(mesDe(hoje)) <= anterior && (!config || mesDe(config.inicio) <= anterior);
        return (
          <section className="v" id="mes">
            <div className="cab"><button onClick={home}>Voltar</button><h2>{maiuscula(nomeMes(m))}</h2><div className="navmes"><button disabled={!temAntes} aria-label="Mês anterior" onClick={() => setTela({ t: "mes", mes: anterior })}>‹</button><button disabled={m >= mesDe(hoje)} aria-label="Próximo mês" onClick={() => setTela({ t: "mes", mes: mesSeguinte(m) })}>›</button></div></div>
            <div className="corpo"><div className="dia cabe"><span /><span>Merenda</span><span>Almoço</span><span>Janta</span></div>
              {(primeiro <= fim ? intervalo(primeiro, fim) : []).reverse().map((d) => { const x = dias.get(d); return <button className="dia" key={d} onClick={() => abrirDia(d)}><span>{Number(d.slice(8))} {diaDaSemana(d).slice(0, 3)}</span>{x ? ITENS.map((i) => <span key={i}>{x[i]}</span>) : <em>{d === hoje ? "Ainda não" : "Sem anotar"}</em>}</button>; })}</div>
            <div className="pe fixo"><div className="tot"><span>Total do mês</span><b>{reais(r.total)}</b></div>
              {m < mesDe(hoje) ? <button className="largo zap" onClick={() => setTela({ t: "plan", mes: m })}>Enviar planilha</button> : <p className="nota">A planilha fica pronta no dia 1º.</p>}</div>
          </section>
        );
      })()}
      {tela.t === "plan" && <Planilha key={tela.mes} mes={tela.mes} hoje={hoje} dias={dias} precos={precos} inicio={config?.inicio ?? null} naFila={Object.keys(fila).length > 0} voltar={home} anotar={ouvir} semRefeicao={(d) => confirmar(d, ZERO)} saiu={() => setTela({ t: "entrar" })} enviado={() => { void atualizar(); home(); }} />}
    </main>
  );
}

function Entrar({ pronto }: { pronto: () => void }) {
  const [codigo, setCodigo] = useState(""), [erro, setErro] = useState(""), [indo, setIndo] = useState(false);
  return (
    <section className="v" id="entrar"><img src="/img/logo.jpg" width={1100} height={772} alt="Restaurante Explosão do Sabor" /><h1>Digite o código</h1><p>Só precisa fazer isso uma vez.</p>
      <form onSubmit={async (e) => { e.preventDefault(); setIndo(true); setErro(""); try { await mandar("/api/entrar", "POST", { codigo }); pronto(); } catch (x) { setErro((x as Error).message); } setIndo(false); }}>
        <input id="codigo" aria-label="Código" autoComplete="off" autoCapitalize="none" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        {erro && <p className="erro" role="alert">{erro}</p>}<button className="largo forte" disabled={indo || !codigo}>{indo ? "Entrando…" : "Entrar"}</button></form></section>
  );
}

function Ouvir({ titulo, cancelar, pronto, falha }: { titulo: string; cancelar: () => void; pronto: (t: string) => void; falha: (t: string, status: number) => void }) {
  const [fase, setFase] = useState<"abrindo" | "ouvindo" | "pensando">("abrindo");
  const barras = useRef<HTMLDivElement>(null), g = useRef<Gravacao | null>(null);
  const volta = useRef({ pronto, falha });
  volta.current = { pronto, falha };
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") throw new Falha(0, "Este celular não grava áudio aqui. Use os botões de mais e menos.");
        const x = await gravar((v) => { [...(barras.current?.children ?? [])].forEach((b, i) => { (b as HTMLElement).style.transform = `scaleY(${Math.max(0.12, Math.min(1, v * (0.55 + ((i * 37) % 10) / 14)))})`; }); });
        g.current = x;
        if (!vivo) return x.cancelar();
        setFase("ouvindo");
        const audio = await x.fim;
        if (!vivo) return;
        if (!audio) throw new Falha(0, "Não ouvi nada. Tente de novo.");
        setFase("pensando");
        const { texto } = await pedir<{ texto: string }>("/api/ouvir", { method: "POST", headers: { "content-type": audio.type }, body: audio });
        if (vivo) volta.current.pronto(texto);
      } catch (e) {
        if (!vivo) return;
        const negado = e instanceof DOMException && e.name === "NotAllowedError";
        volta.current.falha(negado ? "O microfone está bloqueado. Nos Ajustes do iPhone, libere o microfone para este app." : e instanceof Falha ? e.message : "O microfone não abriu. Tente de novo.", e instanceof Falha ? e.status : 0);
      }
    })();
    return () => { vivo = false; g.current?.cancelar(); };
  }, []);
  return (
    <section className="v" id="ouvir"><h2>{titulo}</h2><div className="ondas" ref={barras} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} />)}</div>
      <p role="status">{fase === "abrindo" ? "Abrindo o microfone…" : fase === "pensando" ? "Anotando…" : "“Uma merenda, dois almoços e duas jantas”"}</p>
      {fase === "ouvindo" && <button onClick={() => g.current?.parar()}>Pronto</button>}<button onClick={cancelar}>Cancelar</button></section>
  );
}

function Certo({ titulo, quanto, quando, espera, fim }: { titulo: string; quanto: string; quando: string; espera: boolean; fim: () => void }) {
  const f = useRef(fim);
  f.current = fim;
  useEffect(() => { const t = setTimeout(() => f.current(), espera ? 5000 : 3200); return () => clearTimeout(t); }, [espera]);
  return <section className={"v" + (espera ? " espera" : "")} id="certo" role="status" onClick={fim}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" /><path d="M7 12.5l3.4 3.4L17 9" /></svg><h2>{titulo}</h2><p>{quanto}</p><p>{quando}</p></section>;
}

function Planilha(p: { mes: string; hoje: string; dias: Map<string, Dia>; precos: Estado["precos"]; inicio: string | null; naFila: boolean; voltar: () => void; anotar: (d: string) => void; semRefeicao: (d: string) => void; saiu: () => void; enviado: () => void }) {
  const [envio, setEnvio] = useState<Pronto | null>(null), [erro, setErro] = useState(""), [tocou, setTocou] = useState(false), [vez, setVez] = useState(0);
  const primeiro = p.inicio && p.inicio > p.mes + "-01" ? p.inicio : p.mes + "-01";
  const r = resumir(p.mes, [...p.dias.values()].filter((d) => d.data >= primeiro), p.precos);
  const falta = diasFaltando(p.dias.keys(), primeiro, ultimoDia(p.mes)), pode = !falta.length && !p.naFila;
  const saiu = useRef(p.saiu);
  saiu.current = p.saiu;
  useEffect(() => {
    if (!pode) return;
    let vivo = true;
    setErro("");
    mandar<Pronto>("/api/envios", "POST", { mes: p.mes }).then((e) => vivo && setEnvio(e)).catch((e: Falha) => { if (vivo) e.status === 401 ? saiu.current() : setErro(e.message); });
    return () => { vivo = false; };
  }, [pode, p.mes, vez]);
  if (tocou && envio) return (
    <section className="v" id="ops"><h2>Você enviou no WhatsApp?</h2>
      <button className="largo zap" onClick={async () => { try { await mandar(`/api/envios/${envio.id}`, "POST"); p.enviado(); } catch (e) { setErro((e as Error).message); } }}>Sim, enviei</button>
      <button className="largo claro" onClick={() => setTocou(false)}>Ainda não</button>{erro && <p className="erro" role="alert">{erro}</p>}</section>
  );
  return (
    <section className="v" id="plan">
      <div className="cab"><button onClick={p.voltar}>Voltar</button><h2>Confira {nomeMes(p.mes)}</h2></div>
      <div className="corpo">
        {falta.map((d) => <div className="aviso" key={d}>{nomeDia(d, p.hoje)} está sem anotar.<button onClick={() => p.anotar(d)}>Anotar esse dia</button><button onClick={() => p.semRefeicao(d)}>Não teve refeição</button></div>)}
        {envio?.enviado && <p className="nota">Esta planilha já foi enviada. Você pode mandar de novo.</p>}
        <table><thead><tr><th>Dia</th><th>Merenda</th><th>Almoço</th><th>Janta</th><th>R$</th></tr></thead>
          <tbody>{r.linhas.map((l) => <tr key={l.data}><td>{diaMes(l.data)}</td><td>{l.merenda}</td><td>{l.almoco}</td><td>{l.janta}</td><td>{(l.valor / 100).toLocaleString("pt-BR")}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td>{ITENS.map((i) => <td key={i}>{r.quantidades[i]}</td>)}<td>{(r.total / 100).toLocaleString("pt-BR")}</td></tr></tfoot></table>
      </div>
      <div className="pe fixo"><div className="tot"><span>Total a receber</span><b>{reais(r.total)}</b></div>
        {falta.length ? <p className="nota">Resolva os dias sem anotar para enviar.</p> : p.naFila ? <p className="nota">Esperando a internet para salvar tudo.</p>
          : erro ? <><p className="erro" role="alert">{erro}</p><button className="largo claro" onClick={() => setVez(vez + 1)}>Tentar de novo</button></>
          : envio ? <a className="largo zap" href={envio.link} onClick={() => setTimeout(() => setTocou(true), 600)}>Enviar no WhatsApp</a> : <button className="largo zap" disabled>Preparando…</button>}</div>
    </section>
  );
}
