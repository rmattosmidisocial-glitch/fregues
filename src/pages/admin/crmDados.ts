// CRM de vendas do Freguês (restaurantes que ainda não são clientes) e custos da plataforma.
// Modo real: tabelas leads, lead_notas e custos_plataforma (só administradores). Demonstração: dados fictícios.
import { useCallback, useEffect, useState } from "react";
import { MODO, supabaseAdmin as supabase } from "../../data/dados";

export type Etapa = "contato" | "demo" | "proposta" | "teste" | "cliente" | "perdido";
export type Origem = "site" | "instagram" | "indicacao" | "visita" | "whatsapp" | "evento" | "outro";

export const ETAPAS_CRM: { id: Etapa; rotulo: string; cor: string }[] = [
  { id: "contato", rotulo: "Contato", cor: "#8b7cf6" },
  { id: "demo", rotulo: "Demonstração", cor: "#3b82c4" },
  { id: "proposta", rotulo: "Proposta", cor: "#e0a100" },
  { id: "teste", rotulo: "Em teste", cor: "#2f7d77" },
  { id: "cliente", rotulo: "Cliente", cor: "#2f9e6b" },
  { id: "perdido", rotulo: "Perdido", cor: "#9a8a7d" },
];
export const ORIGENS: Record<Origem, string> = { site: "Site", instagram: "Instagram", indicacao: "Indicação", visita: "Visita", whatsapp: "WhatsApp", evento: "Evento", outro: "Outro" };
export const MOTIVOS_PERDA = ["Achou caro", "Já usa outro sistema", "Não quer sair do iFood", "Sem tempo agora", "Não respondeu mais", "Fechou a casa", "Outro"];

export type Lead = {
  id: string;
  loja: string;
  responsavel: string | null;
  telefone: string | null;
  email: string | null;
  bairro: string | null;
  nicho: string | null;
  origem: Origem;
  etapa: Etapa;
  valor: number | null;
  proximo_contato: string | null;
  proximo_texto: string | null;
  motivo_perda: string | null;
  mensagem: string | null;
  indicado_por: string | null;
  recompensa_em: string | null;
  org_id: string | null;
  criado_em: string;
  etapa_em: string;
};
export type Nota = { id: number; lead_id: string; texto: string; autor: string | null; criado_em: string };
export type Custo = { id: number; mes: string; item: string; valor: number };
export type OrigemCliente = { org_id: string; origem: Origem | null; status: string; cancelamento_motivo: string | null; cancelado_em: string | null };
export type ConfigFin = { custo_cobranca: number; indicacao_desconto: number };

const hoje = () => new Date().toISOString().slice(0, 10);
const diaRel = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
export const mesAtual = () => new Date().toISOString().slice(0, 7) + "-01";
export const CUSTOS_SUGERIDOS = ["Vercel", "Supabase", "WhatsApp (Meta)", "IA (Anthropic)", "Domínio e e-mail", "Asaas (mensalidade)"];

function leadsDemo(): Lead[] {
  const base: [string, string, Origem, Etapa, number][] = [
    ["Pastel do Galo", "Méier", "site", "contato", 0],
    ["Açaí da Praia", "Recreio", "instagram", "contato", -1],
    ["Bistrô Santa", "Santa Teresa", "indicacao", "demo", 2],
    ["Churrascaria Fogo Alto", "Campo Grande", "visita", "demo", -2],
    ["Sushi Leblon Express", "Leblon", "site", "proposta", 1],
    ["Padaria Pão de Ouro", "Tijuca", "whatsapp", "proposta", 0],
    ["Hamburgueria do Porto", "Centro", "indicacao", "teste", 3],
    ["Cantina Bella", "Botafogo", "indicacao", "cliente", 0],
    ["Pizza Express Madureira", "Madureira", "instagram", "perdido", 0],
    ["Doceria Flor", "Niterói - Icaraí", "site", "perdido", 0],
  ];
  return base.map(([loja, bairro, origem, etapa, d], i) => ({
    id: `ld${i + 1}`,
    loja,
    responsavel: ["Carla", "Marcos", "Fernanda", "Jorge", "Patrícia", "Rafael", "Bruno", "Luciana", "Diego", "Sônia"][i],
    telefone: `2199${String(1000000 + i * 7919).slice(0, 7)}`,
    email: null,
    bairro,
    nicho: null,
    origem,
    etapa,
    valor: 189,
    proximo_contato: etapa === "cliente" || etapa === "perdido" ? null : diaRel(d),
    proximo_texto: etapa === "contato" ? "Primeira ligação" : etapa === "demo" ? "Mostrar o painel" : etapa === "proposta" ? "Cobrar resposta da proposta" : "Ver como está o teste",
    motivo_perda: etapa === "perdido" ? (i === 8 ? "Achou caro" : "Não respondeu mais") : null,
    mensagem: origem === "site" ? "Quero entender como funciona o pedido pelo WhatsApp." : null,
    indicado_por: origem === "indicacao" ? "org1" : null,
    recompensa_em: null,
    org_id: etapa === "cliente" ? "org2" : null,
    criado_em: new Date(Date.now() - (5 + i * 4) * 86400000).toISOString(),
    etapa_em: new Date(Date.now() - (1 + i) * 86400000).toISOString(),
  }));
}
function origensDemo(): OrigemCliente[] {
  const ords: (Origem | null)[] = ["indicacao", "instagram", "site", "visita", "indicacao", "instagram", "whatsapp", "indicacao", "site", null];
  return Array.from({ length: 22 }, (_, i) => ({ org_id: `org${i + 1}`, origem: ords[i % ords.length], status: i === 20 || i === 21 ? "cancelada" : "ativa", cancelamento_motivo: i === 20 ? "Achou caro" : i === 21 ? "Fechou a casa" : null, cancelado_em: null }));
}
function custosDemo(): Custo[] {
  const m = mesAtual();
  return [
    { id: 1, mes: m, item: "Vercel", valor: 110 },
    { id: 2, mes: m, item: "Supabase", valor: 135 },
    { id: 3, mes: m, item: "WhatsApp (Meta)", valor: 80 },
    { id: 4, mes: m, item: "IA (Anthropic)", valor: 95 },
  ];
}

export function useCrm(pronto = true) {
  const real = MODO === "real" && !!supabase;
  const [leads, setLeads] = useState<Lead[]>(real ? [] : leadsDemo());
  const [custos, setCustos] = useState<Custo[]>(real ? [] : custosDemo());
  const [origens, setOrigens] = useState<OrigemCliente[]>(real ? [] : origensDemo());
  const [fin, setFin] = useState<ConfigFin>({ custo_cobranca: 1.99, indicacao_desconto: 50 });
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!real || !pronto) return;
    const [l, c, o, f] = await Promise.all([
      supabase!.from("leads").select("*").order("criado_em", { ascending: false }).limit(1000),
      supabase!.from("custos_plataforma").select("*").order("mes", { ascending: false }).limit(500),
      supabase!.rpc("admin_origens"),
      supabase!.from("platform_config").select("custo_cobranca, indicacao_desconto").eq("id", 1).maybeSingle(),
    ]);
    if (l.error) setErro("O CRM ainda não está pronto no banco. Recarregue em instantes.");
    else setErro(null);
    setLeads(((l.data ?? []) as Lead[]).map((x) => ({ ...x, valor: x.valor == null ? null : Number(x.valor) })));
    setCustos(((c.data ?? []) as Custo[]).map((x) => ({ ...x, valor: Number(x.valor) })));
    setOrigens((o.data ?? []) as OrigemCliente[]);
    if (f.data) setFin({ custo_cobranca: Number(f.data.custo_cobranca), indicacao_desconto: Number(f.data.indicacao_desconto) });
  }, [real, pronto]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const err = (e: { message: string } | null) => (e ? e.message.replace(/^.*?:\s*(?=[A-ZÁÉ])/, "") : null);

  return {
    real,
    leads,
    custos,
    origens,
    fin,
    erro,
    recarregar: carregar,
    async salvarLead(l: Partial<Lead> & { loja: string }): Promise<string | null> {
      const campos = {
        loja: l.loja.trim(),
        responsavel: l.responsavel?.trim() || null,
        telefone: (l.telefone ?? "").replace(/\D/g, "") || null,
        email: l.email?.trim().toLowerCase() || null,
        bairro: l.bairro?.trim() || null,
        nicho: l.nicho?.trim() || null,
        origem: l.origem ?? "outro",
        etapa: l.etapa ?? "contato",
        valor: l.valor ?? null,
        proximo_contato: l.proximo_contato || null,
        proximo_texto: l.proximo_texto?.trim() || null,
        motivo_perda: l.etapa === "perdido" ? l.motivo_perda || null : null,
        indicado_por: l.origem === "indicacao" ? l.indicado_por || null : null,
        org_id: l.org_id || null,
      };
      if (campos.loja.length < 2) return "Informe o nome da casa.";
      if (!real) {
        const agora = new Date().toISOString();
        setLeads((ls) => (l.id ? ls.map((x) => (x.id === l.id ? { ...x, ...campos, etapa_em: x.etapa !== campos.etapa ? agora : x.etapa_em } : x)) : [{ ...(campos as Lead), id: `ld${Date.now()}`, mensagem: null, recompensa_em: null, criado_em: agora, etapa_em: agora }, ...ls]));
        return null;
      }
      const r = l.id ? await supabase!.from("leads").update(campos).eq("id", l.id) : await supabase!.from("leads").insert(campos);
      await carregar();
      return err(r.error);
    },
    async mover(id: string, etapa: Etapa, extra: Partial<Lead> = {}): Promise<string | null> {
      const agora = new Date().toISOString();
      setLeads((ls) => ls.map((x) => (x.id === id ? { ...x, ...extra, etapa, etapa_em: agora } : x)));
      if (!real) return null;
      const r = await supabase!
        .from("leads")
        .update({ etapa, ...extra })
        .eq("id", id);
      if (r.error) await carregar();
      return err(r.error);
    },
    async excluirLead(id: string): Promise<string | null> {
      setLeads((ls) => ls.filter((x) => x.id !== id));
      if (!real) return null;
      const r = await supabase!.from("leads").delete().eq("id", id);
      return err(r.error);
    },
    async recompensaDada(id: string) {
      const agora = new Date().toISOString();
      setLeads((ls) => ls.map((x) => (x.id === id ? { ...x, recompensa_em: agora } : x)));
      if (real) await supabase!.from("leads").update({ recompensa_em: agora }).eq("id", id);
    },
    async notas(id: string): Promise<Nota[]> {
      if (!real) return [{ id: 1, lead_id: id, texto: "Conversei por WhatsApp, pediu para mostrar o pedido pelo celular.", autor: "Admin", criado_em: new Date(Date.now() - 2 * 86400000).toISOString() }];
      const r = await supabase!.from("lead_notas").select("*").eq("lead_id", id).order("criado_em", { ascending: false });
      return (r.data ?? []) as Nota[];
    },
    async anotar(id: string, texto: string): Promise<string | null> {
      if (!texto.trim()) return "Escreva a anotação.";
      if (!real) return null;
      const { data } = await supabase!.auth.getSession();
      const r = await supabase!.from("lead_notas").insert({ lead_id: id, texto: texto.trim(), autor: data.session?.user.email ?? null });
      return err(r.error);
    },
    async salvarCusto(mes: string, item: string, valor: number): Promise<string | null> {
      if (!item.trim()) return "Informe o nome do custo.";
      if (!(valor >= 0)) return "Valor inválido.";
      if (!real) {
        setCustos((cs) => {
          const ja = cs.find((c) => c.mes === mes && c.item === item.trim());
          return ja ? cs.map((c) => (c === ja ? { ...c, valor } : c)) : [...cs, { id: Date.now(), mes, item: item.trim(), valor }];
        });
        return null;
      }
      const r = await supabase!.from("custos_plataforma").upsert({ mes, item: item.trim(), valor }, { onConflict: "mes,item" });
      await carregar();
      return err(r.error);
    },
    async removerCusto(id: number): Promise<void> {
      setCustos((cs) => cs.filter((c) => c.id !== id));
      if (real) await supabase!.from("custos_plataforma").delete().eq("id", id);
    },
    async copiarCustos(de: string, para: string): Promise<string | null> {
      const lista = custos.filter((c) => c.mes === de);
      if (!lista.length) return "O mês anterior não tem custos lançados.";
      if (!real) {
        setCustos((cs) => [...cs.filter((c) => c.mes !== para), ...lista.map((c, i) => ({ ...c, id: Date.now() + i, mes: para }))]);
        return null;
      }
      const r = await supabase!.from("custos_plataforma").upsert(
        lista.map((c) => ({ mes: para, item: c.item, valor: c.valor })),
        { onConflict: "mes,item" },
      );
      await carregar();
      return err(r.error);
    },
    async salvarFin(f: ConfigFin): Promise<string | null> {
      setFin(f);
      if (!real) return null;
      const r = await supabase!.from("platform_config").update(f).eq("id", 1);
      return err(r.error);
    },
    async definirOrigem(org: string, origem: Origem | null): Promise<string | null> {
      setOrigens((os) => (os.some((o) => o.org_id === org) ? os.map((o) => (o.org_id === org ? { ...o, origem } : o)) : [...os, { org_id: org, origem, status: "ativa", cancelamento_motivo: null, cancelado_em: null }]));
      if (!real) return null;
      const r = await supabase!.rpc("admin_definir_origem", { p_org: org, p_origem: origem });
      return err(r.error);
    },
  };
}

export const atrasado = (l: Lead) => !!l.proximo_contato && l.proximo_contato < hoje() && l.etapa !== "cliente" && l.etapa !== "perdido";
export const paraHoje = (l: Lead) => l.proximo_contato === hoje() && l.etapa !== "cliente" && l.etapa !== "perdido";
