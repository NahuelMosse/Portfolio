#!/usr/bin/env node
// overflow.mjs [<url>] [--only <selector>]… [--pseudo 1.4]
// Run from the root of the repo of the card; Playwright is found there or at KIT_PLAYWRIGHT_ROOT.
//
// Whether any text overflows its box, measured in the browser: every text element —inside the
// `--only` selectors, or the whole page— at 320, 390, 768, 1280, 1440 and 1920 px wide, first with the real text and
// then with pseudo-localized text (accents, and the text lengthened by the `--pseudo` factor, 1.4 by
// default: translations are longer than the language the screen was drawn in). A finding is an
// element whose content is wider or taller than its box with no scroll declared, text clipped with
// no intentional ellipsis, or a page that scrolls sideways. Text for screen readers only (a 1 px box that clips) is
// not a finding, and neither is anything under `data-overflow-ok` (a marquee, a masked reveal: clipped on purpose).
// With main's version running beside the card's (APP_BASE_URL, kit app up --base), the same page is measured there too: a finding
// main's version shows at the same width and mode, on the same element, is main's debt, listed as info. Without it, all count.
// DOM text that sits over what a <canvas> paints is a finding too (design-checks.mjs `measureTextOverCanvas`); a canvas whose pixels cannot be
// read (WebGL, tainted) is printed as «could not run», never counted as 0 overlaps.
// Exits 0 if nothing of the card's overflows, 1 with one line per finding, 2 if it could not run.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { closeBrowser, trackBrowser } from './browser-lock.mjs';
import { measureTextOverCanvas } from './design-checks.mjs';
import { pageFn } from './page-fn.mjs';

export const WIDTHS = [320, 390, 768, 1280, 1440, 1920];

// Accented, and longer by `factor`: the extra characters repeat the start of the word, so the text
// still wraps at the same places a longer real word would.
export const pseudo = (text, factor = 1.4) => {
  const accented = text.replace(/[aeiouAEIOU]/g, (c) => ({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' }[c]));
  const extra = Math.max(0, Math.ceil(accented.length * (factor - 1)));
  return accented + accented.slice(0, extra);
};

// Playwright from the repo the tool runs in; failing that, from KIT_PLAYWRIGHT_ROOT (the kit's own tests,
// a machine where Playwright lives in another repo). The output always goes under the cwd.
const playwright = () => {
  for (const root of [process.cwd(), process.env.KIT_PLAYWRIGHT_ROOT].filter(Boolean)) {
    const req = createRequire(join(root, 'package.json'));
    for (const name of ['playwright', '@playwright/test']) {
      try { return req(name); } catch {}
    }
  }
  return null;
};

const measure = pageFn('overflow-measure');

const lengthen = pageFn('lengthen-text');

// The element a finding names: what precedes its `: ` measure (`button.btn “Enviar”`); `page: …` names none.
export const elementOf = (finding) => finding.match(/^(.*?”)/)?.[1] ?? '';
// Every finding at every width and mode, as `<width> px · <mode> · <finding>`. DOM text over what a canvas paints is a finding too (real text
// only); a canvas whose pixels cannot be read goes to `unread`, as `<width> px · <canvas> · <reason>`.
const measureAll = async (browser, url, selectors, factor, unread = new Set()) => {
  const found = [];
  for (const width of WIDTHS) {
    for (const mode of ['real text', 'pseudo-localized']) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
      try {
        const response = await page.goto(url, { waitUntil: 'load', timeout: 45000 });
        // An error page is not the page to measure: nothing was audited.
        if (response && response.status() >= 400) throw new Error(`${url} answered HTTP ${response.status()}: the page did not load, nothing was measured.`);
        await page.waitForTimeout(400);
        if (mode !== 'real text') await page.evaluate(lengthen, { selectors, factor, source: pseudo.toString() });
        for (const x of await page.evaluate(measure, { selectors })) found.push(`${width} px · ${mode} · ${x}`);
        if (mode === 'real text') {
          const over = await page.evaluate(measureTextOverCanvas);
          for (const o of over.overlaps) found.push(`${width} px · ${mode} · ${o.canvas} paints under “${o.text}”`);
          for (const o of over.unread) unread.add(`${width} px · ${o.canvas} · ${o.reason}`);
        }
      } finally { await page.close(); }
    }
  }
  return found;
};
// What a finding is compared by against main's version: where, and which element (its measure changes with the text).
const keyOf = (finding) => { const [width, mode, rest] = finding.split(' · '); return `${width} · ${mode} · ${elementOf(rest) || rest.replace(/\(\d+ > \d+\)/, '')}`; };
// `base`: the same page on main's version. A finding it shows too, once per time it shows it, is inherited. A page main does
// not have yet (the card adds it) is compared with main's home instead: what the pages share (header, footer) stays main's,
// and `baseFrom` says so. If main's version cannot be measured at all, every finding is the card's and `baseError` says why.
export const check = async (url, { selectors = [], factor = 1.4, base = null } = {}) => {
  const pw = playwright();
  if (!pw) return { error: 'Playwright is not installed in this repo: `npm i -D playwright` and `npx playwright install chromium`.' };
  const browser = trackBrowser(await pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch()), { tool: 'overflow' });
  try {
    const unread = new Set();
    const found = await measureAll(browser, url, selectors, factor, unread);
    const unreadList = [...unread];
    if (!base) return { problems: found, inherited: [], unread: unreadList };
    let mains;
    let baseFrom = null;
    try { mains = await measureAll(browser, base, selectors, factor); } catch (e) {
      const home = new URL('/', base).href;
      if (home === base) return { problems: found, inherited: [], unread: unreadList, baseError: e.message };
      try { mains = await measureAll(browser, home, selectors, factor); baseFrom = home; } catch { return { problems: found, inherited: [], unread: unreadList, baseError: e.message }; }
    }
    const left = new Map();
    for (const k of mains.map(keyOf)) left.set(k, (left.get(k) ?? 0) + 1);
    const problems = [];
    const inherited = [];
    for (const x of found) { const k = keyOf(x); const n = left.get(k) ?? 0; if (n) left.set(k, n - 1); (n ? inherited : problems).push(x); }
    return { problems, inherited, unread: unreadList, baseFrom };
  } finally {
    await closeBrowser(browser);
  }
};

// The page `url` names, on main's version: only for the shared app (APP_URL's origin, or no APP_URL), never another site.
export const baseUrlOf = (url, env = process.env) => {
  if (!env.APP_BASE_URL) return null;
  try {
    const u = new URL(url);
    if (env.APP_URL && new URL(env.APP_URL).origin !== u.origin) return null;
    return new URL(u.pathname + u.search + u.hash, env.APP_BASE_URL).href;
  } catch { return null; }
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const opt = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
  const url = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? process.env.APP_URL;
  if (!url || args.includes('--help')) {
    console.log('overflow.mjs [<url>] [--only <selector>]… [--pseudo 1.4]   (without <url>: APP_URL of the environment)');
    process.exit(url ? 0 : 2);
  }
  const factor = Number(opt('--pseudo')[0] ?? 1.4);
  if (!(factor >= 1)) { console.error('--pseudo is a factor of 1 or more.'); process.exit(2); }
  const r = await check(url, { selectors: opt('--only'), factor, base: baseUrlOf(url) }).catch((e) => ({ error: e.message }));
  if (r.error) { console.error(r.error); process.exit(2); }
  if (r.baseError) console.log(`main's version could not be measured, every finding counts for the card: ${r.baseError.split('\n')[0]}`);
  const info = () => { if (r.inherited.length) { console.log(`info: ${r.inherited.length} main's version shows too${r.baseFrom ? ' on its home (the page is new)' : ''}, not the card's:`); for (const p of r.inherited.slice(0, 10)) console.log(`- ${p}`); } };
  if (r.unread.length) console.log(`could not run: the pixels of ${r.unread.length} canvas area(s) under text cannot be read, so text over them is not tested:\n${r.unread.slice(0, 10).map((u) => `- ${u}`).join('\n')}`);
  if (!r.problems.length) { console.log(`No text of the card's overflows at ${WIDTHS.join(', ')} px, with real and pseudo-localized text.`); info(); process.exit(0); }
  console.log(`${r.problems.length} to fix:`);
  for (const p of r.problems) console.log(`- ${p}`);
  info();
  process.exit(1);
}
