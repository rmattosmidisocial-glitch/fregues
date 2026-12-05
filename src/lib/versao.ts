// Painel aberto há horas (ou instalado como app) não baixa sozinho a versão nova do sistema.
// Aqui ele confere, de tempos em tempos e sempre que volta para a tela, se saiu versão nova.
// Se saiu: recarrega na hora quando a pessoa volta para o app (ninguém está digitando nesse momento),
// ou mostra um aviso "Atualizar" se ela estiver usando a tela.

const PADRAO = /\/assets\/index-[\w-]+\.js/;
let avisado = false;

function scriptAtual(): string | null {
  for (const s of Array.from(document.scripts)) {
    const m = s.src.match(PADRAO);
    if (m) return m[0];
  }
  return null;
}

async function scriptPublicado(): Promise<string | null> {
  try {
    const r = await fetch(`/index.html?v=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    return (await r.text()).match(PADRAO)?.[0] ?? null;
  } catch {
    return null;
  }
}

function aviso() {
  if (avisado) return;
  avisado = true;
  const el = document.createElement("button");
  el.textContent = "Saiu uma versão nova do Freguês · Toque para atualizar";
  el.setAttribute("style", "position:fixed;left:50%;transform:translateX(-50%);bottom:84px;z-index:9999;background:#f45b26;color:#2b211d;border:0;border-radius:999px;padding:12px 20px;font:600 14px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);cursor:pointer;max-width:92vw");
  el.onclick = () => location.reload();
  document.body.appendChild(el);
}

export function vigiarVersao() {
  const atual = scriptAtual();
  if (!atual) return; // ambiente de desenvolvimento
  let nova = false;
  const conferir = async (voltou: boolean) => {
    if (!nova) {
      const pub = await scriptPublicado();
      nova = !!pub && pub !== atual;
    }
    if (!nova) return;
    // recarrega sozinho só no painel e no Admin; na loja do cliente (carrinho aberto) só avisa
    if (voltou && location.pathname === "/") location.reload();
    else aviso();
  };
  setInterval(() => conferir(false), 5 * 60_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") conferir(true);
  });
  window.addEventListener("focus", () => conferir(false));
}
