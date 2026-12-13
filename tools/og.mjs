// Renders public/assets/og.png and apple-touch-icon.png from the running site (npm run dev on :8418 → PORT=8418).
// Needs Playwright from elsewhere: NODE_PATH=<dir with playwright> node tools/og.mjs public/assets/og.png public/assets/apple-touch-icon.png
import { readFileSync } from 'node:fs';
const font = readFileSync(new URL('../public/fonts/barlow-700.woff2', import.meta.url)).toString('base64');
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable' });
const p = await b.newPage({ viewport: { width: 1200, height: 694 }, colorScheme: 'dark', reducedMotion: 'reduce' });
await p.goto('http://localhost:8418/', { waitUntil: 'networkidle' });
await p.evaluate(() => {
  document.querySelector('.finder').innerHTML = '<p class="kicker">English · On Twitch</p><p class="stream-title">Variety streams</p><p class="when" style="font-size:22px">raindancer118.de</p>';
  document.querySelector('.hero-in').style.minHeight = '630px';
  document.querySelector('.pose').src = '/art/peace.webp';
});
await p.waitForTimeout(500);
await p.screenshot({ path: process.argv[2], clip: { x: 0, y: 64, width: 1200, height: 630 } });
const q = await b.newPage({ viewport: { width: 180, height: 180 } });
await q.setContent(`<style>@font-face{font-family:B;font-weight:700;src:url(data:font/woff2;base64,${font})}body{margin:0}div{width:180px;height:180px;background:#6f45d8;display:grid;place-items:center;font:700 80px B;color:#fff}</style><div>118</div>`);
await q.waitForTimeout(500);
await q.evaluate(() => document.fonts.ready);
await q.screenshot({ path: process.argv[3] });
await b.close();
