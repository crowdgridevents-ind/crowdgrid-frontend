// Records vertical (9:16, 1080x1920) clips of live interactions on public CrowdGrid screens:
// switching the language, changing the ghat on the safest-route map, and filtering events.
// Nothing here signs in or submits anything.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const SITE = 'https://crowdgridevents.vercel.app';
const API = 'https://crowdgrid-backend-o5fh.onrender.com';
const HUB = '/yatra/simhastha-kumbh-2027';
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

for (let i = 0; i < 12; i++) {
  try { if ((await fetch(`${API}/health`)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 5000));
}

const browser = await chromium.launch();

async function open(path) {
  const ctx = await browser.newContext({
    viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, colorScheme: 'light',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('cg-theme', 'light'); localStorage.setItem('cg_tour_done', '1'); localStorage.setItem('cg_lang', 'en'); } catch {}
  });
  const page = await ctx.newPage();
  await page.goto(SITE + path, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(6000);
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} ::-webkit-scrollbar{display:none} *{scrollbar-width:none!important}' });
  return { ctx, page };
}

// A tiny recorder: hold, scroll smoothly, or capture frames while something changes
function recorder(page, name) {
  const dir = `frames/${name}`;
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = async () => page.screenshot({ path: `${dir}/${String(n++).padStart(4, '0')}.png` });
  return {
    async hold(frames) { for (let i = 0; i < frames; i++) await shot(); },
    async scroll(toY, frames) {
      const from = await page.evaluate(() => scrollY);
      for (let i = 0; i < frames; i++) {
        await page.evaluate((v) => scrollTo(0, v), Math.round(from + (toY - from) * ease(i / (frames - 1))));
        await page.waitForTimeout(30);
        await shot();
      }
    },
    async during(action, frames, gapMs = 60) {
      await action();
      for (let i = 0; i < frames; i++) { await page.waitForTimeout(gapMs); await shot(); }
    },
    done() { console.log(`${name}: ${n} frames`); },
  };
}

const yOf = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return el ? Math.max(0, el.getBoundingClientRect().top + scrollY - 90) : 0;
}, sel);

// 1) Language switch: English -> Hindi, then scroll a little
{
  const { ctx, page } = await open('/');
  const r = recorder(page, 'live-01-language-switch');
  await r.hold(30);
  await r.during(() => page.evaluate(() => document.querySelector('[aria-label="Switch to Hindi"]')?.click()), 45, 80);
  await r.scroll(900, 45);
  await r.hold(30);
  r.done();
  await ctx.close();
}

// 2) Safest route: show the map, then pick a different ghat and watch the route redraw
{
  const { ctx, page } = await open(`${HUB}?tab=route`);
  const r = recorder(page, 'live-02-route-change');
  await page.evaluate((v) => scrollTo(0, v), await yOf(page, '#rt-from'));
  await page.waitForTimeout(1500);
  await r.hold(25);
  await r.during(() => page.evaluate(() => {
    const b = [...document.querySelectorAll('[aria-labelledby="rt-to"] button')].find((x) => x.getAttribute('aria-pressed') !== 'true');
    b?.click();
  }), 30, 120);
  await r.scroll((await page.evaluate(() => scrollY)) + 520, 40);
  await r.hold(35);
  r.done();
  await ctx.close();
}

// 3) Events: filter to "Music & concerts", then scroll the results
{
  const { ctx, page } = await open('/events?tab=public');
  const r = recorder(page, 'live-03-events-filter');
  await r.scroll(await yOf(page, '[role="tablist"], h1'), 20);
  await r.hold(20);
  await r.during(() => page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Music/.test(x.textContent || ''));
    b?.click();
  }), 25, 80);
  await r.scroll((await page.evaluate(() => scrollY)) + 1400, 60);
  await r.hold(25);
  r.done();
  await ctx.close();
}

await browser.close();
