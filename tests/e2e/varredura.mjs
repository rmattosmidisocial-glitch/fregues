// Varredura: abre todas as telas do painel e do Admin (computador e celular) no modo demonstração e lista
// erros de código, textos quebrados (undefined/NaN) e telas mais largas que o celular. Rode com o vite em :5191.
import { chromium } from "playwright";
const b = await chromium.launch();
const achados = [];
const rotas = ["painel", "pedidos", "caixa", "salao", "atendimento", "mapa", "fregueses", "automacoes", "formularios", "links", "cardapio", "relatorios", "prejuizos", "config", "loja", "bio", "pesquisa", "termos", "privacidade", "inicio", "rede", "rede-fregueses", "rede-relatorios", "rede-prejuizos", "rede-cardapio", "rede-bio", "rede-equipe", "rede-config"];
for (const [w, h, nome] of [
  [1366, 850, "desk"],
  [390, 844, "cel"],
]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const pg = await ctx.newPage();
  let atual = "";
  pg.on("pageerror", (e) => achados.push(`${nome} #${atual} EXCEÇÃO: ${e.message}`));
  pg.on("console", (m) => {
    if (m.type() === "error") achados.push(`${nome} #${atual} console: ${m.text().slice(0, 200)}`);
  });
  for (const r of rotas) {
    atual = r;
    await pg.goto(`http://localhost:5191/#${r}`);
    await pg.waitForTimeout(1800);
    // overflow horizontal no celular
    if (nome === "cel") {
      const ov = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (ov > 4) achados.push(`cel #${r}: página mais larga que a tela (+${ov}px)`);
    }
    const txt = await pg.locator("body").innerText();
    if (/undefined|NaN|\[object Object\]/.test(txt)) achados.push(`${nome} #${r}: texto estranho na tela: ${(txt.match(/.{0,40}(undefined|NaN|\[object Object\]).{0,40}/) || [])[0]}`);
  }
  // admin abas
  atual = "admin";
  await pg.goto("http://localhost:5191/#admin");
  await pg.waitForTimeout(2000);
  const nav = nome === "desk" ? pg.locator("aside") : pg.locator("nav[aria-label='Administração']");
  const botoes = await nav.getByRole("button").all();
  for (const bt of botoes) {
    const n = (await bt.innerText()).split("\n")[0];
    atual = "admin/" + n;
    await bt.click().catch(() => {});
    await pg.waitForTimeout(900);
    const txt = await pg
      .locator("main")
      .innerText()
      .catch(() => "");
    if (/undefined|NaN|\[object Object\]/.test(txt)) achados.push(`${nome} admin/${n}: texto estranho: ${(txt.match(/.{0,40}(undefined|NaN|\[object Object\]).{0,40}/) || [])[0]}`);
    if (nome === "cel") {
      const ov = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (ov > 4) achados.push(`cel admin/${n}: mais larga que a tela (+${ov}px)`);
    }
  }
  await ctx.close();
}
console.log([...new Set(achados)].join("\n") || "nada");
await b.close();
