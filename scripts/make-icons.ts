// Renders the app icons (PNG) from the same tile art the game uses. Run: npx tsx scripts/make-icons.ts
import pw from 'playwright';
const { chromium } = pw;
import { tileSvg } from '../src/ui/tileArt';
import { RED } from '../src/core/faces';

const svg = tileSvg(RED, 1);
const html = (size: number) => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:radial-gradient(circle at 50% 30%,#4a1f80,#0b0414 75%)">
  <div style="width:${size * 0.5}px;height:${size * 0.62}px;border-radius:${size * 0.07}px;background:linear-gradient(170deg,#fdfbff,#ebe4f6);
    box-shadow:0 ${size * 0.035}px 0 #6a3fb5,0 ${size * 0.045}px 0 #47267f,0 ${size * 0.06}px ${size * 0.05}px rgba(0,0,0,.4);position:relative;transform:rotate(-6deg)">
    <div style="position:absolute;inset:5%">${svg.replace('<svg', '<svg style="width:100%;height:100%;overflow:visible"')}</div>
  </div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size));
  await page.screenshot({ path: `public/icon-${size}.png` });
}
await browser.close();
