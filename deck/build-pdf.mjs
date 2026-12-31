// Renders public/deck/index.html (print mode: one slide per 1920×1080 page, final animation
// state) to public/deck/hlv-presentation.pdf. Usage: node deck/build-pdf.mjs
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const PORT = 4180;
const server = spawn("pnpm", ["exec", "serve", "public", "-l", String(PORT), "--no-clipboard"], { stdio: "ignore" });

try {
  // Wait for the static server.
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/deck/index.html`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`http://localhost:${PORT}/deck/index.html#print`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const missing = await page.evaluate(() => [...document.images].filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.getAttribute("src")));
  if (missing.length) console.warn("Missing images:", missing);
  await page.pdf({ path: "public/deck/hlv-presentation.pdf", width: "1920px", height: "1080px", printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log("PDF written: public/deck/hlv-presentation.pdf");
} finally {
  server.kill();
}
