// Equipe da rede: todo mundo agrupado por unidade (e a central), criar com unidade e função, mover, trocar função, nova senha e tirar acesso.
import { useEffect, useMemo, useState } from "react";
import { KeyRound, Trash2, UserPlus } from "lucide-react";
import { nomeUnidade, supabase, useDados } from "../../data/dados";
import { Caixa, Carregando, Titulo } from "./comum";

const PAPEIS: { v: string; t: string; d: string; central?: boolean; unidade?: boolean }[] = [
  { v: "gerente", t: "Gerente", d: "Cuida da unidade (ou de todas, se for da central)", central: true, unidade: true },
  { v: "analista", t: "Analista", d: "Só vê os números da central. Não muda nada nem entra nas unidades", central: true },
  { v: "caixa", t: "Caixa", d: "Pedidos, caixa, salão e conversas", unidade: true },
  { v: "cozinha", t: "Cozinha", d: "Só a tela de pedidos", unidade: true },
  { v: "garcom", t: "Garçom", d: "Só o salão e as mesas", unidade: true },
  { v: "entregador", t: "Entregador", d: "Só a tela de pedidos", unidade: true },
];
type Membro = { user_id: string; email: string; papel: string; ultimo_login: string | null; provisoria: boolean; unidade_id?: string | null; unidade?: string | null };

const EQUIPE_DEMO = (lojas: { id: string }[]): Membro[] => [
  { user_id: "1", email: "dono@brasaburger.com.br", papel: "dono", ultimo_login: new Date().toISOString(), provisoria: false, unidade_id: null },
  { user_id: "2", email: "financeiro@brasaburger.com.br", papel: "analista", ultimo_login: new Date(Date.now() - 86400000).toISOString(), provisoria: false, unidade_id: null },
  { user_id: "3", email: "ana.penha@brasaburger.com.br", papel: "gerente", ultimo_login: new Date().toISOString(), provisoria: false, unidade_id: lojas[0]?.id },
  { user_id: "4", email: "caixa.penha@brasaburger.com.br", papel: "caixa", ultimo_login: new Date().toISOString(), provisoria: false, unidade_id: lojas[0]?.id },
  { user_id: "5", email: "carla.tijuca@brasaburger.com.br", papel: "gerente", ultimo_login: null, provisoria: true, unidade_id: lojas[1]?.id },
  { user_id: "6", email: "marcos.barra@brasaburger.com.br", papel: "gerente", ultimo_login: new Date(Date.now() - 3 * 86400000).toISOString(), provisoria: false, unidade_id: lojas[2]?.id },
];

const campo = "mt-1 w-full rounded-xl border border-linha bg-carvao px-3 py-2.5 text-[15px] outline-none focus:border-areia";
const opcao = "rounded-lg border border-linha bg-carvao px-2 py-1.5 text-[13px] text-papel";

export function EquipeRede() {
  const d = useDados();
  const real = d.modo === "real" && !!supabase;
  const dono = d.papel === "dono" || !real;
  const [lista, setLista] = useState<Membro[] | null>(null);
  const [erro, setErro] = useState("");
  const [novo, setNovo] = useState<{ email: string; papel: string; senha: string; unidade: string } | null>(null);
  const [pronto, setPronto] = useState<{ email: string; senha: string; papel: string; unidade: string } | null>(null);

  async function carregar() {
    if (!real) return setLista(EQUIPE_DEMO(d.lojas));
    const { data, error } = await supabase!.rpc("equipe_listar_rede", { p_store: d.loja.id });
    if (error) return setErro(error.message.replace(/^.*?:\s*/, ""));
    setLista((data as Membro[]) ?? []);
  }
  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.loja.id]);

  const grupos = useMemo(() => {
    const g: { id: string; titulo: string; membros: Membro[] }[] = [{ id: "", titulo: "Central (vê todas as unidades)", membros: [] }, ...d.lojas.map((l) => ({ id: l.id, titulo: nomeUnidade(l), membros: [] as Membro[] }))];
    for (const m of lista ?? []) (g.find((x) => x.id === (m.unidade_id ?? "")) ?? g[0]).membros.push(m);
    return g;
  }, [lista, d.lojas]);

  if (d.papel === "analista") return <p className="rounded-2xl bg-grafite p-4 text-areia">A equipe é só para o dono da rede.</p>;
  if (!lista) return <Carregando erro={erro} />;

  const limite = real ? (d.plano.usuarios_max ?? null) : null;
  const cheio = limite != null && lista.length >= limite;
  const senhaNova = () =>
    (d.loja.nome || "equipe")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 10) + String(1000 + Math.floor(Math.random() * 9000));
  const nomePapel = (v: string) => (v === "dono" ? "Dono" : (PAPEIS.find((p) => p.v === v)?.t ?? v));
  const nomeLugar = (id: string) => (id ? nomeUnidade(d.lojas.find((l) => l.id === id) ?? { nome: "Unidade" }) : "Central");
  const papeisPara = (unidade: string) => PAPEIS.filter((p) => (unidade ? p.unidade : p.central));

  async function token() {
    const { data } = await supabase!.auth.getSession();
    return data.session?.access_token ?? "";
  }
  async function chamar(corpo: Record<string, unknown>) {
    if (!real) return { ok: false, erro: "Na demonstração nada é salvo." } as const;
    const r = await fetch("/api/conta/equipe", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ org_id: d.loja.org_id, ...corpo }) }).catch(() => null);
    const c = r ? await r.json().catch(() => ({})) : {};
    return r && r.ok ? ({ ok: true, ...c } as const) : ({ ok: false, erro: c.erro || "Não consegui agora." } as const);
  }
  async function criar() {
    if (!novo) return;
    setErro("");
    const r = await chamar({ email: novo.email, papel: novo.papel, senha: novo.senha, unidade: novo.unidade || null });
    if (!r.ok) return setErro(r.erro);
    setPronto({ email: novo.email, senha: "ja_existia" in r && r.ja_existia ? "" : novo.senha, papel: novo.papel, unidade: novo.unidade });
    setNovo(null);
    carregar();
  }
  async function rpc(nome: string, args: Record<string, unknown>) {
    setErro("");
    if (!real) return setErro("Na demonstração nada é salvo.");
    const { error } = await supabase!.rpc(nome, { p_store: d.loja.id, ...args });
    if (error) setErro(error.message.replace(/^.*?:\s*/, ""));
    carregar();
  }
  async function mover(m: Membro, unidade: string) {
    // analista não vai para unidade; vira gerente da unidade escolhida
    if (unidade && m.papel === "analista") await rpc("equipe_mudar", { p_user: m.user_id, p_papel: "gerente" });
    // caixa, cozinha, garçom e entregador na central viram gerente (são funções de loja)
    if (!unidade && !PAPEIS.find((p) => p.v === m.papel)?.central) await rpc("equipe_mudar", { p_user: m.user_id, p_papel: "gerente" });
    await rpc("equipe_unidade", { p_user: m.user_id, p_unidade: unidade || null });
  }
  async function novaSenha(m: Membro) {
    const s = senhaNova();
    if (!confirm(`Criar uma senha provisória nova para ${m.email}? A senha atual dele para de funcionar.`)) return;
    const r = await chamar({ acao: "senha", user_id: m.user_id, senha: s });
    if (!r.ok) return setErro(r.erro);
    setPronto({ email: m.email, senha: s, papel: m.papel, unidade: m.unidade_id ?? "" });
  }

  const linkAcesso = (unidade: string) => {
    const l = d.lojas.find((x) => x.id === unidade);
    return `${window.location.origin}/?r=${l?.slug ?? d.loja.slug}#${unidade ? "painel" : "rede"}`;
  };
  const msgZap = pronto ? `Seu acesso ao Freguês (${nomePapel(pronto.papel)} · ${nomeLugar(pronto.unidade)}):\n\n${linkAcesso(pronto.unidade)}\nE-mail: ${pronto.email}${pronto.senha ? `\nSenha provisória: ${pronto.senha}\n\nNo primeiro acesso, crie a sua senha.` : "\nUse a senha que você já tem."}` : "";

  return (
    <div className="space-y-5">
      <Titulo titulo="Equipe da rede" sub="Todas as pessoas de todas as unidades. Quem é da central vê a rede toda; quem é de uma unidade só vê a dela.">
        {limite != null && (
          <p className="rounded-full bg-grafite px-3.5 py-2 text-[14px]">
            <b className="tabular">
              {lista.length} de {limite}
            </b>{" "}
            usuários do plano
          </p>
        )}
      </Titulo>

      {pronto && (
        <div className="rounded-3xl border border-linha bg-forno p-4 text-[14px]">
          <p className="font-semibold text-manjericao">Pronto. Mande para a pessoa:</p>
          <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-grafite p-2.5">{msgZap}</p>
          <div className="mt-2 flex gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(msgZap)}`} target="_blank" rel="noreferrer" className="flex-1 rounded-xl bg-[#25d366] py-2.5 text-center font-bold text-[#0b2e17]">
              Enviar no WhatsApp
            </a>
            <button onClick={() => setPronto(null)} className="rounded-xl border border-linha px-4 font-semibold">
              Ok
            </button>
          </div>
        </div>
      )}
      {erro && <p className="rounded-2xl bg-[#fbe4e0] p-3 text-[14px] text-[#8e2f2a]">{erro}</p>}

      {grupos.map((g) => (
        <Caixa key={g.id || "central"} titulo={g.titulo} extra={<span className="text-[13px] text-areia">{g.membros.length === 1 ? "1 pessoa" : `${g.membros.length} pessoas`}</span>}>
          <ul className="mt-3 space-y-2 text-[14px]">
            {g.membros.length === 0 && <li className="text-areia">Ninguém ainda.</li>}
            {g.membros.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-grafite px-3 py-2.5">
                <span className="min-w-0">
                  <b className="block break-all">{m.email}</b>
                  <span className="text-[12px] text-areia">{m.ultimo_login ? `Último acesso ${new Date(m.ultimo_login).toLocaleDateString("pt-BR")}` : "Ainda não entrou"}</span>
                </span>
                {m.papel === "dono" || !dono ? (
                  <span className="rounded-full bg-papel px-3 py-1 text-[12px] font-bold text-carvao">{nomePapel(m.papel)}</span>
                ) : (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <select value={m.unidade_id ?? ""} onChange={(e) => mover(m, e.target.value)} aria-label={`Onde ${m.email} trabalha`} className={`max-w-[170px] ${opcao}`}>
                      <option value="">Central</option>
                      {d.lojas.map((l) => (
                        <option key={l.id} value={l.id}>
                          {nomeUnidade(l)}
                        </option>
                      ))}
                    </select>
                    <select value={m.papel} onChange={(e) => rpc("equipe_mudar", { p_user: m.user_id, p_papel: e.target.value })} aria-label={`Função de ${m.email}`} className={opcao}>
                      {papeisPara(m.unidade_id ?? "").map((p) => (
                        <option key={p.v} value={p.v}>
                          {p.t}
                        </option>
                      ))}
                    </select>
                    <button onClick={() => novaSenha(m)} aria-label={`Nova senha para ${m.email}`} title="Nova senha provisória" className="rounded-full p-1.5 text-areia hover:text-papel">
                      <KeyRound className="h-4 w-4" />
                    </button>
                    <button onClick={() => confirm(`Tirar o acesso de ${m.email}?`) && rpc("equipe_mudar", { p_user: m.user_id, p_papel: null })} aria-label={`Tirar ${m.email}`} title="Tirar o acesso" className="rounded-full p-1.5 text-areia hover:text-[#ff8b80]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Caixa>
      ))}

      {dono &&
        (novo ? (
          <div className="space-y-3 rounded-3xl border border-linha bg-forno p-5 text-[14px]">
            <h2 className="flex items-center gap-2 font-semibold">
              <UserPlus className="h-4 w-4 text-brasa" /> Nova pessoa
            </h2>
            <label className="block font-semibold">
              E-mail
              <input type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} className={campo} />
            </label>
            <label className="block font-semibold">
              Onde trabalha
              <select
                value={novo.unidade}
                onChange={(e) => {
                  const u = e.target.value;
                  setNovo({ ...novo, unidade: u, papel: papeisPara(u).some((p) => p.v === novo.papel) ? novo.papel : "gerente" });
                }}
                className={campo}
              >
                {d.lojas.map((l) => (
                  <option key={l.id} value={l.id}>
                    {nomeUnidade(l)} (só vê esta)
                  </option>
                ))}
                <option value="">Central (vê todas as unidades)</option>
              </select>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {papeisPara(novo.unidade).map((p) => (
                <label key={p.v} className={`flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2 ${novo.papel === p.v ? "bg-papel text-carvao" : "bg-grafite"}`}>
                  <input type="radio" name="papel-rede" checked={novo.papel === p.v} onChange={() => setNovo({ ...novo, papel: p.v })} className="mt-1 accent-[#ff5b1f]" />
                  <span>
                    <b>{p.t}</b>
                    <span className="block text-[12px] opacity-80">{p.d}</span>
                  </span>
                </label>
              ))}
            </div>
            <label className="block font-semibold">
              Senha provisória
              <input value={novo.senha} onChange={(e) => setNovo({ ...novo, senha: e.target.value })} className={campo} />
            </label>
            <div className="flex gap-2">
              <button onClick={criar} className="flex-1 rounded-xl bg-brasa py-2.5 font-semibold text-carvao">
                Criar acesso
              </button>
              <button onClick={() => (setNovo(null), setErro(""))} className="rounded-xl border border-linha px-4 font-semibold">
                Cancelar
              </button>
            </div>
          </div>
        ) : cheio ? (
          <p className="rounded-2xl bg-[#fcefd9] p-3 text-[14px] text-[#7a4600]">Todos os {limite} usuários do plano estão em uso. Tire alguém ou fale com o Freguês para liberar mais acessos.</p>
        ) : (
          <button onClick={() => setNovo({ email: "", papel: "gerente", senha: senhaNova(), unidade: d.lojas[0]?.id ?? "" })} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brasa py-3 font-semibold text-carvao hover:bg-mostarda">
            <UserPlus className="h-4 w-4" /> Adicionar pessoa
          </button>
        ))}
    </div>
  );
}
