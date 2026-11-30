// Estorno automático do Pix pago pelo Mercado Pago quando o pedido é cancelado (pela loja ou pelo cliente).
// Pode ser chamado pela loja do cliente ou pelo painel: o servidor confere o pedido e devolve uma vez só.
import { corpoJson, erroServidor, SUPA_URL } from "../../_lib/base.js";
import { atualizar, mp, pedido, segredos } from "../../_lib/loja.js";

const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hs = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };

export default async function estorno(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ erro: "Use POST" });
  const { order_id } = corpoJson(req);
  try {
    const o = order_id && (await pedido(order_id));
    if (!o) return res.status(404).json({ erro: "Pedido não encontrado" });
    if (o.status !== "cancelado" || o.estorno_status !== "processando") return res.status(200).json({ estorno: o.estorno_status || null });
    const pagamentoId = String(o.pagamento_ref || "").replace(/^mp:/, "");
    // trava: só um pedido de estorno sai
    const trava = await fetch(`${SUPA_URL}/rest/v1/orders?id=eq.${o.id}&estorno_status=eq.processando&estorno_detalhe=is.null`, {
      method: "PATCH",
      headers: { ...hs, Prefer: "return=representation" },
      body: JSON.stringify({ estorno_detalhe: "enviando" }),
    });
    const linhas = await trava.json().catch(() => []);
    if (!trava.ok || !linhas.length) return res.status(200).json({ estorno: "processando" });
    try {
      const seg = await segredos(o.store_id);
      if (!seg.mp_token || !pagamentoId) throw new Error("Mercado Pago desconectado");
      await mp(seg.mp_token, `/v1/payments/${encodeURIComponent(pagamentoId)}/refunds`, { method: "POST", headers: { "X-Idempotency-Key": `fregues-estorno-${o.id}` }, body: JSON.stringify({}) });
      await atualizar("orders", `id=eq.${o.id}`, { estorno_status: "feito", estorno_em: new Date().toISOString(), estorno_detalhe: "Estornado pelo Mercado Pago" });
      return res.status(200).json({ estorno: "feito" });
    } catch (e) {
      // não deu: a loja devolve na mão (o painel mostra a pendência)
      await atualizar("orders", `id=eq.${o.id}`, { estorno_status: "falhou", estorno_detalhe: String(e.message).slice(0, 300) });
      return res.status(200).json({ estorno: "falhou" });
    }
  } catch (e) {
    await erroServidor("loja/estorno", e);
    return res.status(500).json({ erro: e.message });
  }
}
