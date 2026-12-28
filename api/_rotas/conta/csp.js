// Relatórios da política de conteúdo (CSP) do navegador: anota no monitor de erros o que seria bloqueado.
// Enquanto a política está em modo de observação, isso mostra se algo legítimo ficou de fora antes de ligar de verdade.
import { corpoJson, rpcServidor, ipDe, dentroDoLimite } from "../../_lib/base.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(204).end();
  const ip = ipDe(req);
  if (ip && !(await dentroDoLimite(`csp:${ip}`, 20, 60))) return res.status(204).end();
  const b = corpoJson(req);
  const lista = Array.isArray(b) ? b.map((x) => x?.body || x) : [b["csp-report"] || b];
  for (const r of lista.slice(0, 5)) {
    const bloqueado = String(r?.["blocked-uri"] || r?.blockedURL || "").slice(0, 200);
    const regra = String(r?.["effective-directive"] || r?.effectiveDirective || r?.["violated-directive"] || "").slice(0, 60);
    const pagina = String(r?.["document-uri"] || r?.documentURL || "")
      .replace(/[?#].*$/, "")
      .slice(0, 200);
    if (!bloqueado && !regra) continue;
    try {
      await rpcServidor("registrar_erro", { p_origem: "csp", p_mensagem: `CSP ${regra}: ${bloqueado}`, p_pilha: "", p_rota: pagina });
    } catch {
      /* sem monitor, segue */
    }
  }
  return res.status(204).end();
}
