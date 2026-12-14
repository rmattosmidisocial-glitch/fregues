// Link da rede (/rede/<nome>): o freguês informa o endereço e vai para a unidade que entrega ali.
// Também lista as unidades para quem quer retirar ou já sabe onde pedir.
import { useEffect, useState } from "react";
import { AtSign, MapPin, MessageCircle, Search, Store } from "lucide-react";
import { Logo } from "../../components/Logo";
import { nomeUnidade, supabase } from "../../data/dados";
import { buscarCep, localizar } from "../../data/endereco";
import { brl } from "../../data/mock";

type Unidade = { slug: string; nome: string; unidade: string | null; regiao: string | null; bairro: string | null; aberta: boolean; logo_url: string | null };
type Rede = { nome: string; unidades: Unidade[]; logo_url?: string | null; cor?: string | null; instagram?: string | null; whatsapp?: string | null };
type Escolha = { atende: boolean; slug?: string; nome?: string; unidade?: string | null; taxa?: number; tempo_min?: number; tempo_max?: number; bairro?: string };

const DEMO: Rede = {
  nome: "Brasa Burger",
  instagram: "brasaburger",
  whatsapp: "21999990000",
  unidades: [
    { slug: "brasa-burger", nome: "Brasa Burger", unidade: "Unidade 1", regiao: "Penha", bairro: "Vila da Penha", aberta: true, logo_url: null },
    { slug: "brasa-burger-tijuca", nome: "Brasa Burger Tijuca", unidade: "Unidade 2", regiao: "Tijuca", bairro: "Tijuca", aberta: true, logo_url: null },
    { slug: "brasa-burger-barra", nome: "Brasa Burger Barra", unidade: "Unidade 3", regiao: "Barra", bairro: "Barra da Tijuca", aberta: false, logo_url: null },
  ],
};

export function RedeLoja() {
  const slug = decodeURIComponent(window.location.pathname.split("/")[2] || "").toLowerCase();
  const [rede, setRede] = useState<Rede | null | undefined>(undefined);
  const [cep, setCep] = useState("");
  const [numero, setNumero] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState("");
  const [escolha, setEscolha] = useState<Escolha | null>(null);

  useEffect(() => {
    if (!supabase) return setRede(DEMO);
    supabase.rpc("rede_publica", { p_slug: slug }).then(({ data }) => setRede((data as Rede) ?? null));
  }, [slug]);

  useEffect(() => {
    if (rede) document.title = `${rede.nome} · Peça na unidade mais perto`;
  }, [rede]);

  async function procurar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEscolha(null);
    if (cep.replace(/\D/g, "").length !== 8) return setErro("Digite o CEP com 8 números.");
    setBuscando(true);
    try {
      const end = await buscarCep(cep);
      if (!end) return setErro("Não achei esse CEP. Confira os números.");
      const ponto = await localizar(end, numero);
      if (!ponto) return setErro("Não consegui achar esse endereço no mapa.");
      if (!supabase) {
        setEscolha({ atende: true, slug: "brasa-burger", nome: "Brasa Burger", unidade: "Unidade 1", taxa: 6.9, tempo_min: 30, tempo_max: 45, bairro: end.bairro });
        return;
      }
      const { data } = await supabase.rpc("rede_escolher", { p_slug: slug, p_lon: ponto.coord[0], p_lat: ponto.coord[1] });
      const r = (data as Escolha) ?? { atende: false };
      setEscolha({ ...r, taxa: r.taxa != null ? Number(r.taxa) : undefined, bairro: r.bairro ?? end.bairro });
    } finally {
      setBuscando(false);
    }
  }

  if (rede === undefined) return <div className="grid min-h-screen place-items-center bg-carvao text-areia">Abrindo…</div>;
  if (rede === null)
    return (
      <div className="grid min-h-screen place-items-center bg-carvao p-6 text-center">
        <div>
          <Logo />
          <p className="mt-6 font-display text-[24px] font-extrabold">Rede não encontrada</p>
          <p className="mt-2 text-areia">Confira o link que você recebeu.</p>
        </div>
      </div>
    );

  const logo = rede.logo_url || rede.unidades.find((u) => u.logo_url)?.logo_url;
  const cor = rede.cor || undefined;
  return (
    <div className="min-h-screen bg-carvao text-papel" style={cor ? ({ "--color-brasa": cor } as React.CSSProperties) : undefined}>
      <div className="mx-auto max-w-[560px] px-4 py-8">
        <div className="text-center">
          {logo ? <img src={logo} alt="" className="mx-auto h-20 w-20 rounded-full object-cover" /> : <Store className="mx-auto h-12 w-12 text-brasa" />}
          <h1 className="mt-3 font-display text-[clamp(1.8rem,7vw,2.4rem)] font-extrabold leading-tight">{rede.nome}</h1>
          <p className="mt-1 text-areia">
            {rede.unidades.length} {rede.unidades.length === 1 ? "unidade" : "unidades"} · peça na que entrega no seu endereço
          </p>
        </div>

        <form onSubmit={procurar} className="mt-6 rounded-3xl border border-linha bg-forno p-5">
          <p className="flex items-center gap-2 font-semibold">
            <MapPin className="h-4 w-4 text-brasa" /> Onde você está?
          </p>
          <div className="mt-3 grid grid-cols-[1fr_110px] gap-2">
            <input inputMode="numeric" value={cep} onChange={(e) => setCep(e.target.value.replace(/[^\d-]/g, "").slice(0, 9))} placeholder="CEP" aria-label="CEP" className="rounded-xl border border-linha bg-carvao px-4 py-3 text-[16px]" />
            <input inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value.slice(0, 8))} placeholder="Número" aria-label="Número" className="rounded-xl border border-linha bg-carvao px-4 py-3 text-[16px]" />
          </div>
          {erro && <p className="mt-2 text-[14px] font-semibold text-tomate">{erro}</p>}
          <button disabled={buscando} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-brasa py-3.5 text-[16px] font-bold text-carvao disabled:opacity-60">
            <Search className="h-4 w-4" /> {buscando ? "Procurando a unidade…" : "Achar a unidade"}
          </button>
          {escolha &&
            (escolha.atende && escolha.slug ? (
              <div className="mt-4 rounded-2xl bg-[#e2f2ea] p-4 text-[#1b6149]">
                <p className="text-[14px]">Quem entrega em {escolha.bairro || "seu endereço"}:</p>
                <p className="font-display text-[20px] font-extrabold">{escolha.nome}</p>
                {escolha.unidade && <p className="text-[13px] font-semibold opacity-80">{escolha.unidade}</p>}
                <p className="text-[14px]">
                  Entrega {escolha.taxa ? brl(escolha.taxa) : "grátis"}
                  {escolha.tempo_min ? ` · ${escolha.tempo_min}–${escolha.tempo_max} min` : ""}
                </p>
                <a href={`/${escolha.slug}`} className="mt-3 block rounded-full bg-[#1b6149] py-3 text-center font-bold text-white">
                  Fazer o pedido
                </a>
              </div>
            ) : (
              <p className="mt-4 rounded-2xl bg-[#fcefd9] p-4 text-[14px] text-[#7a4600]">Ainda não entregamos nesse endereço. Você pode retirar em uma das unidades abaixo.</p>
            ))}
        </form>

        <h2 className="mt-7 font-semibold">Unidades</h2>
        <ul className="mt-3 space-y-2">
          {rede.unidades.map((u) => (
            <li key={u.slug}>
              <a href={`/${u.slug}`} className="flex items-center gap-3 rounded-2xl border border-linha bg-forno p-4 hover:border-areia">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${u.aberta ? "bg-manjericao" : "bg-fumo"}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{nomeUnidade(u)}</span>
                  <span className="block truncate text-[13px] text-areia">
                    {u.nome}
                    {u.bairro ? ` · ${u.bairro}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold text-areia">{u.aberta ? "Aberta" : "Fechada"}</span>
              </a>
            </li>
          ))}
        </ul>
        {(rede.instagram || rede.whatsapp) && (
          <div className="mt-6 flex justify-center gap-2">
            {rede.instagram && (
              <a href={`https://instagram.com/${rede.instagram}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border border-linha bg-forno px-4 py-2.5 text-[14px] font-semibold">
                <AtSign className="h-4 w-4" /> Instagram
              </a>
            )}
            {rede.whatsapp && (
              <a href={`https://wa.me/55${rede.whatsapp}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border border-linha bg-forno px-4 py-2.5 text-[14px] font-semibold">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            )}
          </div>
        )}
        <p className="mt-8 flex justify-center opacity-70">
          <a href="https://usefregues.com.br" className="flex items-center gap-1.5 text-[12px] text-areia">
            Loja feita com <Logo />
          </a>
        </p>
      </div>
    </div>
  );
}
