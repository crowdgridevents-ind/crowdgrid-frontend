// Records a smooth top-to-bottom scroll of live CrowdGrid pages.
// Each frame is an exact screenshot at a set scroll position, so the video is perfectly smooth.
// Usage: node record-scroll.mjs  (needs playwright + chromium; ffmpeg joins the frames afterwards)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const SITE = 'https://crowdgridevents.vercel.app';
const API = 'https://crowdgrid-backend-o5fh.onrender.com';
const PAGES = [
  { name: 'homepage', path: '/' },
  { name: 'events', path: '/events' },
  { name: 'events-public', path: '/events?tab=public' },
];
const FPS = 30;
const SECONDS = 5;
const FRAMES = FPS * SECONDS;
const HOLD = 6; // still frames at the start and end, inside the 5 s

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // ease-in-out cubic

// Wake the free Render server so real data (not sample placeholders) is shown
for (let i = 0; i < 12; i++) {
  try {
    const r = await fetch(`${API}/health`);
    if (r.ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 5000));
}
await fetch(`${API}/api/events`).catch(() => {});

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light' });
await ctx.addInitScript(() => {
  try { localStorage.setItem('cg-theme', 'light'); localStorage.setItem('cg_tour_done', '1'); } catch {}
});

for (const p of PAGES) {
  const page = await ctx.newPage();
  await page.goto(SITE + p.path, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(6000); // let real data replace the sample cards and fonts settle
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} ::-webkit-scrollbar{display:none} *{scrollbar-width:none!important}' });

  // Visit the whole page once so lazy images and on-scroll animations have loaded
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y <= total; y += 400) {
    await page.evaluate((v) => scrollTo(0, v), y);
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(2500);

  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const dir = `frames/${p.name}`;
  mkdirSync(dir, { recursive: true });
  const moving = FRAMES - 2 * HOLD;
  for (let f = 0; f < FRAMES; f++) {
    const t = Math.min(1, Math.max(0, (f - HOLD) / (moving - 1)));
    const y = Math.round(ease(t) * max);
    await page.evaluate((v) => scrollTo(0, v), y);
    await page.waitForTimeout(40);
    await page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.png` });
  }
  console.log(`${p.name}: ${FRAMES} frames, scrolled ${max}px`);
  await page.close();
}
await browser.close();
