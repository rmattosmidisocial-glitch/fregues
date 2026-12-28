// Formulário "Quero testar" do site (usefregues.com.br): vira um contato no CRM do Admin.
import { corpoJson, rpcServidor, erroServidor, ipDe, dentroDoLimite } from "../../_lib/base.js";

const ORIGENS = ["https://usefregues.com.br", "https://www.usefregues.com.br", "https://fregues-site.vercel.app", "http://localhost:5191"];

export default async function handler(req, res) {
  const o = req.headers.origin;
  if (o && ORIGENS.includes(o)) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ erro: "Use POST" });
  const b = corpoJson(req);
  // campo escondido: robô preenche, gente não vê
  if (b.site) return res.status(200).json({ ok: true });
  const ip = ipDe(req);
  if (ip && !(await dentroDoLimite(`lead:${ip}`, 3, 60))) return res.status(429).json({ erro: "Você já mandou seus dados. A gente chama você no WhatsApp em breve." });
  const txt = (v, n) => String(v ?? "").slice(0, n);
  try {
    await rpcServidor("lead_do_site", { p_loja: txt(b.loja, 120), p_responsavel: txt(b.responsavel, 120), p_telefone: txt(b.telefone, 30), p_email: txt(b.email, 160), p_bairro: txt(b.bairro, 120), p_mensagem: txt(b.mensagem, 1000) });
    return res.status(200).json({ ok: true });
  } catch (e) {
    const m = String(e?.message || "");
    if (/WhatsApp válido|nome da casa/.test(m)) return res.status(400).json({ erro: "Informe o nome da casa e um WhatsApp com DDD." });
    await erroServidor("lead", e);
    return res.status(502).json({ erro: "Não consegui enviar agora. Chame no WhatsApp." });
  }
}
