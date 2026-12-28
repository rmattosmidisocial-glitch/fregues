import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, LifeBuoy, Activity, Armchair, Calculator, BookOpen, ChefHat, ClipboardList, Link2, Lock, LogOut, Map as MapIcon, UserRound, MessagesSquare, Settings, Sparkles, Users, Workflow, X, BarChart3, TrendingDown, ChevronUp, ChevronDown, Moon, Sun, Store, Building2, Check } from "lucide-react";
import { useCrescer } from "../../data/crescer";
import { useSalao } from "../../data/salao";
import { useAtendimentoPainel } from "../../data/atendimento";
import { useFormulariosPainel } from "../../data/formularios";
import { useLinksPainel } from "../../data/links";
import { definirTema, useTema } from "../../tema";
import { Atendimento } from "./Atendimento";
import { Automacoes } from "./Automacoes";
import { Formularios } from "./Formularios";
import { Links } from "./Links";
import { Salao } from "./Salao";
import { Caixa } from "./Caixa";
import { Logo } from "../../components/Logo";
import type { Rota } from "../../router";
import { estaNaUnidade, nomeUnidade, supabase, trocarUnidade, voltarParaCentral, useDados } from "../../data/dados";
import { Login } from "./Login";
import { Pulso } from "./Pulso";
import { Pedidos } from "./Pedidos";
import { MapaAtuacao } from "./Mapa";
import { Fregueses } from "./Fregueses";
import { Cardapio } from "./Cardapio";
import { Copiloto } from "./Copiloto";
import { MinhaConta, PrimeiraSenha } from "./MinhaConta";
import { LinkDaLoja } from "./LinkDaLoja";
import { Configuracoes } from "./Configuracoes";
import { Relatorios } from "./Relatorios";
import { Prejuizos } from "./Prejuizos";
import { Rede } from "./Rede";
import { FreguesesRede } from "../central/Fregueses";
import { RelatoriosRede } from "../central/Relatorios";
import { PrejuizosRede } from "../central/Prejuizos";
import { CardapioRede, alteracoesNovas } from "../central/Cardapio";
import { BioRede, ConfigRede } from "../central/Config";
import { EquipeRede } from "../central/Equipe";
import { DEMO_REDE, useRede, type Alteracao, type ConfigRede as TConfigRede } from "../../data/rede";
import { AceiteTermos, VERSAO_TERMOS } from "../publico/Legal";
import { MarcaDagua } from "../../components/MarcaDagua";
import { ImpressaoAutomatica } from "../../components/ImpressaoAutomatica";
import { usePref } from "../../data/prefs";
import { Ajuda } from "./Ajuda";
import { AlertaPedidos, AlertaRajada } from "../../components/AlertaPedidos";
import { BloqueadoNoPlano } from "../../components/Plano";
import type { Modulo } from "../../data/dados";

type Item = { rota: Rota; rotulo: string; curto: string; icone: React.ReactNode; grupo: "Operação" | "Crescer" | "Loja" };
const ITENS: Item[] = [
  { rota: "painel", rotulo: "Pulso", curto: "Pulso", grupo: "Operação", icone: <Activity className="h-5 w-5" /> },
  { rota: "caixa", rotulo: "Caixa e balcão", curto: "Caixa", grupo: "Operação", icone: <Calculator className="h-5 w-5" /> },
  { rota: "salao", rotulo: "Salão e mesas", curto: "Salão", grupo: "Operação", icone: <Armchair className="h-5 w-5" /> },
  { rota: "pedidos", rotulo: "Pedidos", curto: "Pedidos", grupo: "Operação", icone: <ChefHat className="h-5 w-5" /> },
  { rota: "atendimento", rotulo: "Atendimento", curto: "Conversas", grupo: "Operação", icone: <MessagesSquare className="h-5 w-5" /> },
  { rota: "cardapio", rotulo: "Cardápio", curto: "Cardápio", grupo: "Operação", icone: <BookOpen className="h-5 w-5" /> },
  { rota: "mapa", rotulo: "Território", curto: "Território", grupo: "Operação", icone: <MapIcon className="h-5 w-5" /> },
  { rota: "fregueses", rotulo: "Fregueses", curto: "Fregueses", grupo: "Crescer", icone: <Users className="h-5 w-5" /> },
  { rota: "automacoes", rotulo: "Automações", curto: "Automações", grupo: "Crescer", icone: <Workflow className="h-5 w-5" /> },
  { rota: "formularios", rotulo: "Formulários", curto: "Formulários", grupo: "Crescer", icone: <ClipboardList className="h-5 w-5" /> },
  { rota: "links", rotulo: "Links da bio", curto: "Links", grupo: "Crescer", icone: <Link2 className="h-5 w-5" /> },
  { rota: "relatorios", rotulo: "Relatórios", curto: "Relatórios", grupo: "Loja", icone: <BarChart3 className="h-5 w-5" /> },
  { rota: "prejuizos", rotulo: "Prejuízos", curto: "Prejuízos", grupo: "Loja", icone: <TrendingDown className="h-5 w-5" /> },
  { rota: "config", rotulo: "Configurações", curto: "Ajustes", grupo: "Loja", icone: <Settings className="h-5 w-5" /> },
];

// Central da rede: painel próprio, só de análise (sem operação)
type ItemC = { rota: Rota; rotulo: string; curto: string; icone: React.ReactNode; grupo: "Rede" | "Crescer" | "Lojas"; soDono?: boolean };
const ITENS_CENTRAL: ItemC[] = [
  { rota: "rede", rotulo: "Visão da rede", curto: "Visão", grupo: "Rede", icone: <Eye className="h-5 w-5" /> },
  { rota: "rede-fregueses", rotulo: "Fregueses da rede", curto: "Fregueses", grupo: "Crescer", icone: <Users className="h-5 w-5" /> },
  { rota: "rede-relatorios", rotulo: "Relatórios", curto: "Relatórios", grupo: "Lojas", icone: <BarChart3 className="h-5 w-5" /> },
  { rota: "rede-prejuizos", rotulo: "Prejuízos", curto: "Prejuízos", grupo: "Lojas", icone: <TrendingDown className="h-5 w-5" /> },
  { rota: "rede-cardapio", rotulo: "Cardápio das unidades", curto: "Cardápio", grupo: "Lojas", icone: <BookOpen className="h-5 w-5" /> },
  { rota: "rede-bio", rotulo: "Link da bio", curto: "Bio", grupo: "Lojas", icone: <Link2 className="h-5 w-5" /> },
  { rota: "rede-equipe", rotulo: "Equipe", curto: "Equipe", grupo: "Lojas", icone: <UserRound className="h-5 w-5" />, soDono: true },
  { rota: "rede-config", rotulo: "Configurações", curto: "Ajustes", grupo: "Lojas", icone: <Settings className="h-5 w-5" /> },
];
const ROTAS_CENTRAL = ITENS_CENTRAL.map((i) => i.rota);

/** Número no menu: mudanças no cardápio das unidades que a central ainda não viu. */
function useAlteracoesNovas(ligado: boolean) {
  const r = useRede<Alteracao[]>("rede_alteracoes", { p_dias: 30 }, DEMO_REDE.rede_alteracoes, ligado);
  const [, setVisto] = useState(0);
  useEffect(() => {
    const on = () => setVisto((n) => n + 1);
    window.addEventListener("fregues-alteracoes-vistas", on);
    return () => window.removeEventListener("fregues-alteracoes-vistas", on);
  }, []);
  return ligado ? alteracoesNovas(r.dado) : 0;
}

// o que cada função da equipe enxerga no painel
const POR_PAPEL: Record<string, Rota[]> = {
  caixa: ["caixa", "salao", "pedidos", "atendimento", "config"],
  cozinha: ["pedidos", "config"],
  garcom: ["salao"],
  entregador: ["pedidos"],
  analista: ROTAS_CENTRAL.filter((r) => r !== "rede-equipe"),
};

/** Rede: troca de unidade no cartão da loja (menu lateral). */
function SeletorUnidade({ rota }: { rota: Rota }) {
  const d = useDados();
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);
  const atual = d.lojas.find((l) => l.slug === d.loja.slug);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setAberto(!aberto)} aria-haspopup="menu" aria-expanded={aberto} aria-label="Trocar de unidade" className="flex w-full items-start justify-between gap-2 text-left">
        <span className="min-w-0">
          <span className="block truncate font-display text-[17px] font-bold leading-tight">{d.loja.nome}</span>
          <span className="block truncate text-[13px] text-areia">{atual?.unidade ? nomeUnidade(atual) : d.loja.bairro}</span>
        </span>
        <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-areia" />
      </button>
      {aberto && (
        <div role="menu" className="menu-solido absolute left-0 top-full z-50 mt-2 w-full min-w-[220px] rounded-2xl border border-linha p-1.5 shadow-2xl">
          {d.central && (
            <button role="menuitem" onClick={() => (setAberto(false), voltarParaCentral())} className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-semibold hover:bg-grafite ${rota.startsWith("rede") ? "text-brasa" : ""}`}>
              <Building2 className="h-4 w-4" /> Central da rede
            </button>
          )}
          {d.lojas.map((l) => (
            <button
              key={l.id}
              role="menuitem"
              onClick={() => {
                setAberto(false);
                trocarUnidade(l.slug, rota.startsWith("rede") ? "painel" : rota);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px] hover:bg-grafite"
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${l.aberta ? "bg-manjericao" : "bg-fumo"}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{nomeUnidade(l)}</span>
                {l.unidade && <span className="block truncate text-[12px] text-areia">{l.nome}</span>}
              </span>
              {l.slug === d.loja.slug && <Check className="h-4 w-4 shrink-0 text-brasa" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Acao = { rotulo: string; icone: React.ReactNode; href?: string; onClick?: () => void; perigo?: boolean };

/** Um botão só para a conta: minha loja, tema, ajuda, configurações, minha conta e sair. Abre para cima (menu lateral) ou para baixo (celular). */
function MenuConta({ titulo, subtitulo, acoes, paraBaixo }: { titulo: string; subtitulo: string; acoes: Acao[]; paraBaixo?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  const inicial = (titulo.trim()[0] || "F").toUpperCase();
  const Seta = paraBaixo ? ChevronDown : ChevronUp;
  return (
    <div ref={ref} className={`relative ${paraBaixo ? "" : "min-w-0 flex-1"}`}>
      <button
        onClick={() => setAberto(!aberto)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label="Menu da conta"
        className={paraBaixo ? "grid h-9 w-9 place-items-center rounded-full bg-grafite font-display text-[15px] font-bold" : `flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition ${aberto ? "bg-grafite" : "hover:bg-grafite"}`}
      >
        {paraBaixo ? (
          inicial
        ) : (
          <>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-grafite font-display text-[15px] font-bold">{inicial}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{titulo}</span>
              <span className="block truncate text-[12px] text-areia">{subtitulo}</span>
            </span>
            <Seta className="h-4 w-4 shrink-0 text-areia" />
          </>
        )}
      </button>
      {aberto && (
        <div role="menu" className={`menu-solido absolute z-50 w-[236px] rounded-2xl border border-linha p-1.5 shadow-2xl ${paraBaixo ? "right-0 top-11" : "bottom-full left-0 mb-2"}`}>
          {paraBaixo && (
            <p className="border-b border-linha px-3 pb-2 pt-1.5">
              <span className="block truncate text-[14px] font-semibold">{titulo}</span>
              <span className="block truncate text-[12px] text-areia">{subtitulo}</span>
            </p>
          )}
          {acoes.map((a) => {
            const cls = `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition hover:bg-grafite ${a.perigo ? "text-tomate" : "text-papel"}`;
            return a.href ? (
              <a key={a.rotulo} role="menuitem" href={a.href} onClick={() => setAberto(false)} className={cls}>
                {a.icone} {a.rotulo}
              </a>
            ) : (
              <button
                key={a.rotulo}
                role="menuitem"
                onClick={() => {
                  setAberto(false);
                  a.onClick?.();
                }}
                className={cls}
              >
                {a.icone} {a.rotulo}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PainelLayout({ rota }: { rota: Rota }) {
  const [copiloto, setCopiloto] = useState(false);
  const [conta, setConta] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const d = useDados();
  const [imprimirAuto] = usePref("pedidos-imprimir", false);
  const restrito = d.modo === "real" && d.papel ? POR_PAPEL[d.papel] : undefined;
  // Relatórios é opcional: só aparece quando o dono liga em Configurações
  const tema = useTema();
  const TODOS_VIS = (restrito ? ITENS.filter((i) => restrito.includes(i.rota)) : ITENS).filter((i) => i.rota !== "relatorios" || d.modo === "demo" || d.loja.relatorios_ativo);
  // Configurações sai da lista de abas e vai para o menu da conta, sobrando espaço para as abas do dia a dia
  // rede: a central só aparece para quem cuida de todas as unidades, numa empresa com mais de uma
  // (ou no plano que permite mais de uma loja, para o dono conseguir abrir a segunda unidade)
  const ehRede = d.central && (d.lojas.length > 1 || (d.plano.lojas_max ?? 1) > 1);
  const analista = d.papel === "analista";
  // na central (painel próprio, só análise) ou dentro de uma unidade
  const emCentral = (ehRede || analista) && (rota.startsWith("rede") || analista);
  const ITENS_C = ITENS_CENTRAL.filter((i) => !i.soDono || d.papel === "dono" || d.modo === "demo");
  const novasCardapio = useAlteracoesNovas(emCentral);
  const nomeRede = useRede<TConfigRede>("rede_config", {}, DEMO_REDE.rede_config, emCentral).dado?.nome;
  const ITENS_VIS = emCentral ? ITENS_C : TODOS_VIS.filter((i) => i.rota !== "config");
  const outrasUnidades = d.lojas.filter((l) => l.slug !== d.loja.slug);
  const temConfig = TODOS_VIS.some((i) => i.rota === "config");
  const acoesConta: Acao[] = [
    ...(!restrito && !emCentral ? [{ rotulo: "Minha loja", icone: <Store className="h-4 w-4" />, href: "#loja" }] : []),
    { rotulo: tema === "noturno" ? "Modo claro" : "Modo escuro", icone: tema === "noturno" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />, onClick: () => definirTema(tema === "noturno" ? "claro" : "noturno") },
    { rotulo: "Ajuda e suporte", icone: <LifeBuoy className="h-4 w-4" />, onClick: () => setAjuda(true) },
    ...(ehRede && !emCentral ? [{ rotulo: "Voltar para a central", icone: <Building2 className="h-4 w-4" />, onClick: voltarParaCentral }] : []),
    ...(emCentral && !analista ? d.lojas : ehRede ? outrasUnidades : []).map((l) => ({ rotulo: `${emCentral ? "Entrar na" : "Ir para"} ${nomeUnidade(l)}`, icone: <Store className="h-4 w-4" />, onClick: () => trocarUnidade(l.slug, emCentral ? "painel" : rota) })),
    ...(temConfig && !emCentral ? [{ rotulo: "Configurações", icone: <Settings className="h-4 w-4" />, href: "#config" }] : []),
    ...(d.sessao ? [{ rotulo: "Minha conta", icone: <UserRound className="h-4 w-4" />, onClick: () => setConta(true) }] : []),
    ...(d.sessao ? [{ rotulo: "Sair", icone: <LogOut className="h-4 w-4" />, onClick: () => d.acoes.sair(), perigo: true }] : []),
  ];
  const nomeConta = (d.sessao?.user.user_metadata?.nome as string | undefined) || d.sessao?.user.email?.split("@")[0] || d.loja.nome || "Minha conta";
  const papelConta = d.modo === "demo" ? "Demonstração" : ({ dono: "Dono", gerente: "Gerente", caixa: "Caixa", cozinha: "Cozinha", garcom: "Garçom", entregador: "Entregador", analista: "Analista" }[d.papel ?? "dono"] ?? "Equipe");
  const chefe = !restrito; // dono e gerente
  const copilotoVisivel = chefe && !emCentral; // o Copiloto conversa sobre uma loja
  // partes que dependem do plano
  const MODULO_DA_ROTA: Partial<Record<Rota, Modulo>> = { automacoes: "automacoes", formularios: "formularios", links: "links" };
  const liberado = (m?: Modulo) => !m || d.modo === "demo" || d.plano.modulos.includes(m);
  const temIA = liberado("ia");
  const bloqueio = MODULO_DA_ROTA[rota] && !liberado(MODULO_DA_ROTA[rota]) ? MODULO_DA_ROTA[rota] : undefined;
  useEffect(() => {
    if (restrito && !restrito.includes(rota)) window.location.hash = "#" + restrito[0];
  }, [restrito, rota]);
  // central da rede: quem cuida de todas as unidades começa na central; entra numa unidade só quando escolhe
  useEffect(() => {
    if (d.modo !== "real" || !ehRede || restrito) return;
    if (rota === "painel" && !estaNaUnidade()) window.location.hash = "#rede";
  }, [d.modo, ehRede, restrito, rota]);
  // rota da central sem ser da central (unidade digitou o endereço): volta para o painel da unidade
  useEffect(() => {
    if (rota.startsWith("rede") && !d.carregando && d.modo === "real" && d.sessao && !d.central) window.location.hash = "#painel";
  }, [rota, d.carregando, d.modo, d.sessao, d.central]);
  const [suporte, setSuporte] = useState("21967640607");
  // aceite dos termos: null = ainda conferindo
  const [aceitou, setAceitou] = useState<boolean | null>(null);
  useEffect(() => {
    if (!supabase || !d.sessao) return;
    supabase
      .from("termos_aceites")
      .select("versao")
      .eq("versao", VERSAO_TERMOS)
      .maybeSingle()
      .then(({ data, error }) => setAceitou(error ? true : !!data));
  }, [d.sessao]);
  useEffect(() => {
    supabase?.rpc("config_publica").then(({ data }) => {
      const w = (data as { whatsapp: string }[] | null)?.[0]?.whatsapp;
      if (w) setSuporte(w.replace(/\D/g, ""));
    });
  }, []);
  const [assin, setAssin] = useState<{ status: string; plano_nome: string; teste_ate: string | null; proximo_vencimento: string | null; valor: number } | null>(null);
  useEffect(() => {
    if (!supabase || !d.sessao) return;
    supabase.rpc("minha_assinatura").then(({ data }) => setAssin((data as typeof assin) ?? null));
  }, [d.sessao]);
  useAtendimentoPainel(d.loja.id, d.modo === "real" && !!d.sessao);
  useLinksPainel(d.loja.id, d.modo === "real" && !!d.sessao, d.loja.nome, d.loja.bairro);
  useFormulariosPainel(
    d.loja.id,
    d.modo === "real" && !!d.sessao,
    d.loja.nome,
    [...d.cardapio].sort((a, b) => Number(!!b.maisPedido) - Number(!!a.maisPedido)).map((p) => p.nome),
  );
  const naoLidas = useCrescer((s) => s.conversas.filter((c) => c.naoLida).length);
  const paraConfirmar = useCrescer((s) => s.forms.reduce((n, f) => n + (f.confirmar ? f.respostas.filter((r) => r.situacao === "nova").length : 0), 0));
  // Salão: mesa chamando o garçom ou pedindo a conta, e pedido do QR esperando confirmação. Caixa: mesas com a conta pedida.
  const salao = useSalao("menu");
  const mesasAvisando = new Set([...salao.chamados.map((c) => c.table_id), ...salao.itens.filter((i) => i.status === "aguardando").map((i) => salao.comandas.find((c) => c.id === i.tab_id)?.table_id ?? i.tab_id)]).size;
  const contasPedidas = salao.comandas.filter((c) => c.status === "conta").length;
  const contador = (r: Rota) => (r === "pedidos" ? d.pedidos.filter((p) => p.status === "novo").length : r === "atendimento" ? naoLidas : r === "formularios" ? paraConfirmar : r === "salao" ? mesasAvisando : r === "caixa" ? contasPedidas : r === "rede-cardapio" ? novasCardapio : 0);
  const dicaContador = (r: Rota, n: number) => (r === "salao" ? `${n} mesa${n > 1 ? "s" : ""} pedindo atenção` : r === "caixa" ? `${n} conta${n > 1 ? "s" : ""} pedida${n > 1 ? "s" : ""}` : r === "rede-cardapio" ? `${n} ${n > 1 ? "mudanças novas" : "mudança nova"} no cardápio` : `${n} para ver`);
  // botão = liga/desliga manual; o texto mostra se está aberta de verdade (horário e pausa)
  const aberta = d.loja.ligada ?? d.loja.aberto;
  const setAberta = (v: boolean) => d.acoes.setAberta(v);
  if (d.modo === "real" && d.carregando) return <div className="tema-claro grid min-h-screen place-items-center bg-carvao text-areia">Abrindo o painel…</div>;
  if (d.modo === "real" && !d.sessao) return <Login />;
  if (d.modo === "real" && d.sessao?.user.user_metadata?.trocar_senha) return <PrimeiraSenha />;
  if (d.modo === "real" && d.sessao && aceitou === false)
    return (
      <AceiteTermos
        aceitar={async () => {
          const { error } = await supabase!.from("termos_aceites").insert({ versao: VERSAO_TERMOS });
          if (error && !/duplicate/i.test(error.message)) return error.message;
          setAceitou(true);
          return null;
        }}
      />
    );
  if (d.modo === "real" && d.sessao && d.semAcesso)
    return (
      <div className="grid min-h-screen place-items-center bg-carvao p-4">
        <div className="w-full max-w-[440px] rounded-3xl border border-linha bg-forno p-6">
          <h1 className="font-display text-[26px] font-extrabold leading-tight">Este login não é desta loja</h1>
          <p className="mt-2 text-[15px] text-areia">
            Você entrou como <b className="text-papel">{d.sessao.user.email}</b>, que não tem acesso ao painel de {d.loja.nome || "esta loja"}. Saia e entre com o e-mail e a senha do dono da loja.
          </p>
          <button onClick={() => d.acoes.sair()} className="mt-5 w-full rounded-xl bg-brasa py-3.5 text-[17px] font-bold text-carvao hover:bg-mostarda">
            Sair e entrar com outro login
          </button>
        </div>
      </div>
    );
  return (
    <div className="tema-claro min-h-screen bg-carvao text-papel md:grid md:grid-cols-[248px_1fr]">
      <MarcaDagua />
      {imprimirAuto && <ImpressaoAutomatica />}
      {!emCentral && (!restrito || restrito.includes("pedidos")) && d.papel !== "entregador" && <AlertaPedidos />}
      {!emCentral && (!restrito || restrito.includes("pedidos")) && <AlertaRajada />}
      {ajuda && <Ajuda fechar={() => setAjuda(false)} tela={ITENS.find((i) => i.rota === rota)?.rotulo ?? String(rota)} />}
      <aside className="tema-escuro sticky top-0 z-[2] hidden h-screen flex-col bg-forno px-4 py-5 md:flex">
        <a href="#painel" aria-label="Freguês, início do painel" className="px-2">
          <Logo />
        </a>
        {emCentral ? (
          <div className="mt-5 rounded-2xl bg-grafite p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-brasa">
              <Building2 className="h-3.5 w-3.5" /> Central da rede
            </p>
            <p className="mt-1 truncate font-display text-[17px] font-bold leading-tight">{nomeRede || d.loja.nome}</p>
            <p className="text-[13px] text-areia">
              {d.lojas.length} {d.lojas.length === 1 ? "unidade" : "unidades"}
              {analista ? " · só leitura" : ""}
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl bg-grafite p-3">
            {ehRede && (
              <button onClick={voltarParaCentral} className="mb-2.5 flex w-full items-center gap-1.5 rounded-xl bg-papel px-3 py-2 text-[13px] font-bold text-carvao hover:bg-mostarda">
                <ArrowLeft className="h-4 w-4" /> Voltar para a central
              </button>
            )}
            {d.lojas.length > 1 ? (
              <SeletorUnidade rota={rota} />
            ) : (
              <>
                <p className="font-display text-[17px] font-bold leading-tight">{d.loja.nome}</p>
                <p className="text-[13px] text-areia">{d.loja.bairro}</p>
              </>
            )}
            <button onClick={() => setAberta(!aberta)} className={`mt-3 flex w-full items-center justify-between rounded-xl px-3 py-2 text-[14px] font-semibold ${aberta && d.loja.aberto ? "bg-[#e2f2ea] text-[#1b6149]" : aberta ? "bg-[#fcefd9] text-[#7a4600]" : "bg-[#fbe4e0] text-[#9b3530]"}`}>
              <span className="text-left">
                {!aberta ? "Loja desligada" : d.loja.aberto ? "Loja aberta" : "Fora do horário"}
                {aberta && d.loja.horario && <span className="block text-[11px] font-normal opacity-80">{d.loja.horario}</span>}
              </span>
              <span className={`relative h-5 w-9 rounded-full ${aberta ? "bg-manjericao" : "bg-tomate"}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${aberta ? "left-[18px]" : "left-0.5"}`} />
              </span>
            </button>
          </div>
        )}
        <nav className="scroll-thin mt-5 min-h-0 flex-1 space-y-0.5 overflow-y-auto" aria-label="Painel">
          {ITENS_VIS.map((i, k) => {
            const ativo = rota === i.rota;
            const n = contador(i.rota);
            const titulo = k === 0 || ITENS_VIS[k - 1].grupo !== i.grupo;
            return (
              <div key={i.rota}>
                {titulo && <p className={`px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-fumo ${k ? "pt-4" : ""}`}>{i.grupo}</p>}
                <a key={i.rota} href={`#${i.rota}`} aria-current={ativo ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] transition ${ativo ? "bg-papel font-semibold text-carvao" : "text-areia hover:bg-grafite hover:text-papel"}`}>
                  {i.icone}
                  {i.rotulo}
                  {!liberado(MODULO_DA_ROTA[i.rota]) && <Lock className="ml-auto h-3.5 w-3.5 text-fumo" aria-label="Não incluso no seu plano" />}
                  {n > 0 && (
                    <span title={dicaContador(i.rota, n)} aria-label={dicaContador(i.rota, n)} className="tabular ml-auto rounded-full bg-brasa px-2 text-[12px] font-bold text-carvao">
                      {n}
                    </span>
                  )}
                </a>
              </div>
            );
          })}
        </nav>
        <div className="mt-3 flex items-center gap-2 border-t border-linha pt-3">
          <MenuConta titulo={nomeConta} subtitulo={papelConta} acoes={acoesConta} />
          {copilotoVisivel && (
            <button onClick={() => setCopiloto(true)} aria-label="Copiloto Chef" title="Copiloto Chef" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brasa text-carvao transition hover:bg-mostarda">
              <Sparkles className="h-5 w-5" />
            </button>
          )}
        </div>
      </aside>

      <div className="relative z-[3] min-w-0 pb-24 md:pb-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-linha bg-carvao/90 px-4 py-3 backdrop-blur md:hidden">
          <Logo />
          <span className="flex items-center gap-2">
            {copilotoVisivel && (
              <button onClick={() => setCopiloto(true)} className="flex items-center gap-2 rounded-full bg-brasa px-3 py-2 text-[14px] font-semibold text-carvao">
                <Sparkles className="h-4 w-4" /> Copiloto
              </button>
            )}
            <MenuConta titulo={nomeConta} subtitulo={papelConta} acoes={acoesConta} paraBaixo />
          </span>
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
          {chefe && assin && assin.status !== "ativa" && (
            <p className={`mb-4 rounded-2xl p-4 text-[15px] ${assin.status === "teste" ? "bg-[#dff1ee] text-[#1f5f59]" : "bg-[#fcefd9] text-[#7a4600]"}`}>
              {assin.status === "teste" && `Você está no período de teste do plano ${assin.plano_nome} até ${assin.teste_ate ? new Date(assin.teste_ate + "T12:00:00").toLocaleDateString("pt-BR") : "breve"}.`}
              {assin.status === "atrasada" && `Sua mensalidade do Freguês está em atraso. Regularize para a loja não sair do ar.`}
              {assin.status === "suspensa" && `Sua loja está fora do ar por falta de pagamento. Fale com a equipe do Freguês para reativar.`}
              {assin.status === "cancelada" && `Sua assinatura do Freguês foi cancelada.`}{" "}
              <a href={`https://wa.me/55${suporte}`} target="_blank" rel="noreferrer" className="font-semibold underline">
                Falar com o Freguês
              </a>
            </p>
          )}
          {d.erro && <p className="mb-4 rounded-2xl bg-[#fbe4e0] p-4 text-[#8e2f2a]">{d.erro === "FORA_DO_AR" ? "Loja não encontrada para este login." : d.erro}</p>}
          {chefe && !emCentral && (rota === "painel" || rota === "cardapio" || (rota === "links" && !bloqueio) || (d.modo === "real" && d.loja.publicada === false)) && <LinkDaLoja />}
          {rota === "painel" && <Pulso abrirCopiloto={() => setCopiloto(true)} />}
          {rota === "pedidos" && <Pedidos />}
          {rota === "mapa" && <MapaAtuacao />}
          {rota === "fregueses" && <Fregueses />}
          {rota === "cardapio" && <Cardapio />}
          {rota === "caixa" && <Caixa />}
          {rota === "salao" && <Salao />}
          {rota === "atendimento" && <Atendimento />}
          {bloqueio && <BloqueadoNoPlano modulo={bloqueio} suporte={suporte} />}
          {rota === "automacoes" && !bloqueio && <Automacoes />}
          {rota === "formularios" && !bloqueio && <Formularios />}
          {rota === "links" && !bloqueio && <Links />}
          {rota === "config" && <Configuracoes />}
          {rota === "relatorios" && chefe && <Relatorios />}
          {rota === "prejuizos" && chefe && <Prejuizos />}
          {rota.startsWith("rede") && !emCentral && <p className="rounded-2xl bg-grafite p-4 text-areia">A central aparece no plano Rede ou quando a empresa tem mais de uma unidade.</p>}
          {emCentral && rota === "rede" && <Rede />}
          {emCentral && rota === "rede-fregueses" && <FreguesesRede />}
          {emCentral && rota === "rede-relatorios" && <RelatoriosRede />}
          {emCentral && rota === "rede-prejuizos" && <PrejuizosRede />}
          {emCentral && rota === "rede-cardapio" && <CardapioRede />}
          {emCentral && rota === "rede-bio" && <BioRede />}
          {emCentral && rota === "rede-equipe" && <EquipeRede />}
          {emCentral && rota === "rede-config" && <ConfigRede />}
        </main>
      </div>

      <nav className="nav-inferior scroll-thin fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-linha bg-forno md:hidden" aria-label="Painel">
        {ITENS_VIS.map((i) => (
          <a key={i.rota} href={`#${i.rota}`} aria-current={rota === i.rota ? "page" : undefined} className={`relative flex min-w-[76px] flex-col items-center gap-1 px-1 py-2.5 text-[11px] ${rota === i.rota ? "text-brasa" : "text-areia"}`}>
            {i.icone}
            {i.curto}
            {contador(i.rota) > 0 && <span aria-label={dicaContador(i.rota, contador(i.rota))} className="absolute right-4 top-1.5 h-2 w-2 rounded-full bg-brasa" />}
          </a>
        ))}
      </nav>

      {conta && <MinhaConta fechar={() => setConta(false)} />}
      {copiloto && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setCopiloto(false)}>
          <div role="dialog" aria-label="Copiloto Chef" className="flex h-full w-full max-w-[460px] flex-col border-l border-linha bg-forno" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-linha px-5 py-4">
              <p className="flex items-center gap-2 font-display text-[20px] font-bold">
                <Sparkles className="h-5 w-5 text-brasa" /> Copiloto Chef
              </p>
              <button onClick={() => setCopiloto(false)} aria-label="Fechar o Copiloto" className="rounded-full p-2 hover:bg-grafite">
                <X className="h-5 w-5" />
              </button>
            </div>
            {temIA ? <Copiloto /> : <BloqueadoNoPlano modulo="ia" suporte={suporte} />}
          </div>
        </div>
      )}
    </div>
  );
}
