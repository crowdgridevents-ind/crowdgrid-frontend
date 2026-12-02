// Records short vertical (9:16, 1080x1920) clips of live CrowdGrid screens for an Instagram reel.
// Each frame is an exact screenshot at a set scroll position, so every clip is perfectly smooth.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const SITE = 'https://crowdgridevents.vercel.app';
const API = 'https://crowdgrid-backend-o5fh.onrender.com';
const FPS = 30;
const HUB = '/yatra/simhastha-kumbh-2027';

// seconds = clip length; scroll = how far to travel in px (null = whole page)
const CLIPS = [
  { name: 'reel-01-home', path: '/', seconds: 6, scroll: null },
  { name: 'reel-02-yatra-hub', path: HUB, seconds: 5, scroll: 1600 },
  { name: 'reel-03-stay-booking', path: `${HUB}?tab=lodging`, seconds: 4, scroll: 1400 },
  { name: 'reel-04-safe-route', path: `${HUB}?tab=route`, seconds: 4, scroll: 1200 },
  { name: 'reel-05-sos', path: `${HUB}?tab=sos`, seconds: 4, scroll: 1000 },
  { name: 'reel-06-events', path: '/events?tab=public', seconds: 5, scroll: 2600 },
  { name: 'reel-07-hindi', path: '/', seconds: 4, scroll: 1400, lang: 'hi' },
];

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

for (let i = 0; i < 12; i++) {
  try { if ((await fetch(`${API}/health`)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 5000));
}
await fetch(`${API}/api/events`).catch(() => {});

const browser = await chromium.launch();

for (const c of CLIPS) {
  const ctx = await browser.newContext({
    viewport: { width: 432, height: 768 },
    deviceScaleFactor: 2.5, // 432x768 CSS px -> 1080x1920 video
    isMobile: true,
    hasTouch: true,
    colorScheme: 'light',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  await ctx.addInitScript((lang) => {
    try {
      localStorage.setItem('cg-theme', 'light');
      localStorage.setItem('cg_tour_done', '1');
      localStorage.setItem('cg_lang', lang);
    } catch {}
  }, c.lang || 'en');
  const page = await ctx.newPage();
  await page.goto(SITE + c.path, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(c.lang ? 9000 : 6000); // real data, fonts and (for Hindi) translations settle
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} ::-webkit-scrollbar{display:none} *{scrollbar-width:none!important}' });

  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y <= total; y += 300) {
    await page.evaluate((v) => scrollTo(0, v), y);
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(2500);

  const full = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const max = Math.max(0, c.scroll == null ? full : Math.min(c.scroll, full));
  const frames = FPS * c.seconds;
  const hold = 8;
  const moving = frames - 2 * hold;
  const dir = `frames/${c.name}`;
  mkdirSync(dir, { recursive: true });
  for (let f = 0; f < frames; f++) {
    const t = Math.min(1, Math.max(0, (f - hold) / (moving - 1)));
    await page.evaluate((v) => scrollTo(0, v), Math.round(ease(t) * max));
    await page.waitForTimeout(40);
    await page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.png` });
  }
  console.log(`${c.name}: ${frames} frames, scrolled ${max}px of ${full}px`);
  await ctx.close();
}
await browser.close();
