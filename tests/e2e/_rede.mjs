import { chromium } from "playwright";
const b = await chromium.launch();
const erros = [];
for (const [w, h, n] of [[1366, 900, "desk"], [390, 844, "cel"]]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } });
  pg.on("pageerror", (e) => erros.push(e.message));
  await pg.goto("http://localhost:5191/#rede");
  await pg.getByText("Faturamento por unidade").waitFor();
  await pg.screenshot({ path: `/tmp/rede-${n}.png`, fullPage: true });
  if (n === "desk") {
    await pg.getByLabel("Trocar de unidade").click();
    await pg.waitForTimeout(300);
    await pg.screenshot({ path: `/tmp/rede-seletor.png` });
    await pg.keyboard.press("Escape");
  }
  await pg.goto("http://localhost:5191/rede/brasa");
  await pg.getByText("Achar a unidade").waitFor();
  await pg.screenshot({ path: `/tmp/rede-pub-${n}.png`, fullPage: true });
}
console.log("erros", erros);
await b.close();
