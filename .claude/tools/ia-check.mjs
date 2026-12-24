#!/usr/bin/env node
// ia-check.mjs specs/<card> [<url>]
// Run from the root of the repo of the card; Playwright is found there or at KIT_PLAYWRIGHT_ROOT. Without <url>: APP_URL.
//
// Whether a product screen shows what `## Information` of the card says, measured in the browser at 1440x900 and 390x844 on load,
// with no interaction. A field is found by its label as the card writes it (case and a trailing colon aside). Findings:
//   - a glance or detail field whose label is not on the page;
//   - a glance field of D1 (the main decision) outside the first viewport; another glance field not visible without interaction;
//   - an audit field in the first viewport;
//   - a glance value that does not stand out from its label (not larger, heavier or of more contrast, or smaller), or that is cut;
//   - a `signal:` state of the card shown without its tone (red for danger; amber or red for warning, in its text, background,
//     border or an icon beside it), a value past the `limit:` of its field in plain text, and, when any of them is on the page,
//     none in the first viewport;
//   - fields not grouped by decision: under 70 % of the visible fields have, as their nearest field, one of the same decision;
//   - at 1024 px or wider, on a page taller than two viewports: scrolled to the end, no glance field of D1 is still in view (the
//     key facts stay in a header that sticks, as Salesforce's highlights panel, the Dynamics 365 header and Fiori's object page do);
//   - a label-value list (`dl`) whose values, beside their labels, start at more than one x: the eye loses the column;
//   - under 640 px, a control (button, select, a text input, summary, role=button) under 44 px tall;
//   - scrolled to the middle of the page, bars that stay on screen (fixed, or sticky and stuck, as wide as most of the viewport)
//     covering more than 35 % of it: on a phone the reading area is what is left;
//   - disclosures (`details`) nested more than two deep, and a table inside a table;
//   - the information rows of design-checks.mjs: numbers right-aligned in their cells, no table built of divs, data in the first
//     viewport, one spacing scale.
// Exits 0 if nothing is found, 1 with one line per finding, 2 if it could not run.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { closeBrowser, trackBrowser } from './browser-lock.mjs';
import { readCard } from './card-doc.mjs';
import { TONES, breaches, informationOf, numberOf } from './information.mjs';
import { INFORMATION_ROWS, informationRows, measureProduct } from './design-checks.mjs';
import { pageFn } from './page-fn.mjs';

export const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
export const GROUPED = 0.7;
export const KEPT_FROM = 1024;
export const TOUCH_MIN = 44;
export const TOUCH_BELOW = 640;
export const COVER_MAX = 0.35;
export const DEPTH_MAX = 2;

const playwright = () => {
  for (const root of [process.cwd(), process.env.KIT_PLAYWRIGHT_ROOT].filter(Boolean)) {
    const req = createRequire(join(root, 'package.json'));
    for (const name of ['playwright', '@playwright/test']) {
      try { return req(name); } catch {}
    }
  }
  return null;
};

export const locate = pageFn('locate-fields');

export const measurePage = pageFn('measure-page');

// Pure: the findings of one viewport from what `locate` read for the fields of `## Information`.
export const findings = (fields, located, viewport, main = 'D1') => {
  const at = `${viewport.width} px`;
  const out = [];
  const name = (f) => `«${f.label}» (${f.tier}${f.serves.length ? `, ${f.serves.join(',')}` : ''})`;
  const by = new Map(located.map((l) => [l.label, l]));
  for (const f of fields) {
    const l = by.get(f.label);
    if (!l) continue;
    if (f.tier !== 'audit' && !l.found) { out.push(`${at} · ${name(f)} is not on the page: the screen labels it as the card does`); continue; }
    if (f.tier === 'glance') {
      if (f.serves.includes(main) && !l.first) out.push(`${at} · ${name(f)} is ${l.visible ? `below the first viewport (at ${l.top} px, the viewport ends at ${viewport.height})` : 'not visible on load'}: the main decision is read without scrolling`);
      else if (!f.serves.includes(main) && !l.visible) out.push(`${at} · ${name(f)} is not visible without interaction: a glance field is never behind a tab, a disclosure or a drawer`);
      const v = l.value; const o = l.own;
      if (v && o) {
        const smaller = v.size < o.size - 0.5;
        const stands = v.size > o.size + 0.5 || v.weight > o.weight || v.contrast > o.contrast * 1.1;
        if (smaller || !stands) out.push(`${at} · ${name(f)}: its value «${v.text}» (${v.size}px ${v.weight}) does not stand out from its label (${o.size}px ${o.weight}) · the value is larger, heavier or of more contrast, never smaller`);
      }
      if (v?.cut) out.push(`${at} · ${name(f)}: its value «${v.text}» is cut · a key value is read whole: give it the room, let it wrap or shorten its label, never an ellipsis`);
    }
    if (f.tier === 'audit' && l.found && l.first) out.push(`${at} · ${name(f)} is in the first viewport: audit data stays out of the first view (below, or one interaction away)`);
  }
  // Grouped by decision: the nearest visible field of each one serves one of its decisions.
  const placed = fields.filter((f) => f.serves.length && by.get(f.label)?.visible);
  const decisions = new Set(placed.flatMap((f) => f.serves));
  if (placed.length >= 4 && decisions.size >= 2) {
    const gap = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom));
    const strays = placed.filter((f) => {
      const near = placed.filter((g) => g !== f).sort((g, h) => gap(by.get(f.label).box, by.get(g.label).box) - gap(by.get(f.label).box, by.get(h.label).box))[0];
      return !near.serves.some((d) => f.serves.includes(d));
    });
    const share = 1 - strays.length / placed.length;
    if (share < GROUPED) out.push(`${at} · fields not grouped by decision: ${Math.round(share * 100)}% have a field of their own decision as the nearest (min ${Math.round(GROUPED * 100)}%) · strays: ${strays.slice(0, 5).map((f) => `«${f.label}»`).join(', ')}`);
  }
  return out;
};

// Pure: scrolled to the end of a long page, at least one glance field of the main decision is still in view.
export const kept = (fields, located, viewport, main = 'D1') => {
  const keys = fields.filter((f) => f.tier === 'glance' && f.serves.includes(main));
  if (!keys.length || located.some((l) => keys.some((f) => f.label === l.label) && l.first)) return [];
  return [`${viewport.width} px · scrolled to the end, no glance field of ${main} is in view (${keys.map((f) => `«${f.label}»`).join(', ')}): on a long record the key facts stay in a header that sticks`];
};

// Pure: what blocks the decision is shown as such. Each signal state in its tone (a warning may be shown as danger, never plain),
// each value past its limit toned, and on load one of them in the first viewport: the user came to find it.
export const signalFindings = (info, { fields: located, signals: shown }, viewport) => {
  const at = `${viewport.width} px`;
  const out = [];
  const color = { danger: 'red', warning: 'amber' };
  const toned = (want, got) => (want === 'danger' ? got.includes('danger') : got.some((t) => TONES.includes(t)));
  const blocking = [];
  for (const s of info.signals.filter((x) => TONES.includes(x.tone))) {
    const mine = shown.filter((o) => s.words.includes(o.word));
    blocking.push(...mine.map((o) => ({ name: `«${o.word}»`, first: o.first })));
    const plain = mine.filter((o) => !toned(s.tone, o.tones));
    for (const word of new Set(plain.map((o) => o.word))) {
      const n = plain.filter((o) => o.word === word).length;
      out.push(`${at} · «${word}» is shown ${n === 1 ? 'once' : `${n} times`} without its tone (${s.tone}) · a state that blocks the decision carries its word, a mark and its tone: a badge or an icon in ${color[s.tone]}`);
    }
  }
  const by = new Map(located.map((l) => [l.label, l]));
  for (const f of info.fields.filter((x) => x.limit)) {
    const v = by.get(f.label)?.value;
    if (!v || !breaches(numberOf(v.text), f.limit)) continue;
    blocking.push({ name: `«${f.label}» ${v.text}`, first: v.first });
    if (!v.tones?.length) out.push(`${at} · «${f.label}» is ${v.text}, past its limit (${f.limit.text}), in plain text · a value past its limit is toned and its limit is shown beside it`);
  }
  if (blocking.length && !blocking.some((b) => b.first)) out.push(`${at} · what blocks the decision (${[...new Set(blocking.map((b) => b.name))].slice(0, 4).join(', ')}) is not in the first viewport · the user came to find it: an exceptions strip under the header names each one and leads to it`);
  return out;
};

// Pure: the findings of one viewport from what `measurePage` read.
export const pageFindings = (m, viewport) => {
  const at = `${viewport.width} px`;
  const out = [];
  for (const d of m.ragged) out.push(`${at} · label-value list «${d.label}…»: its ${d.pairs} values start at ${d.columns} different x over ${d.spread} px · the values of a list share one column (a grid, or one label width)`);
  if (m.small.length) out.push(`${at} · ${m.small.length} control${m.small.length > 1 ? 's' : ''} under ${TOUCH_MIN} px tall: ${m.small.slice(0, 4).map((c) => `«${c.name}» ${c.height} px`).join(', ')} · on a phone a control is ${TOUCH_MIN} px tall at least`);
  if (m.cover > COVER_MAX) out.push(`${at} · mid-page, the bars that stay on screen (${[...new Set(m.bars)].join(', ')}) cover ${Math.round(m.cover * 100)} % of it (max ${Math.round(COVER_MAX * 100)} %) · a stuck header keeps two or three facts on a phone, the rest scrolls with the page`);
  if (m.depth > DEPTH_MAX) out.push(`${at} · disclosures nested ${m.depth} deep (max ${DEPTH_MAX}) · a section, then one «show more»: a third level hides what the user came for`);
  if (m.nestedTables) out.push(`${at} · ${m.nestedTables} table${m.nestedTables > 1 ? 's' : ''} inside a table · the detail of a row goes to its own row, a panel or the record it opens`);
  return out;
};

export const check = async (cardDir, url) => {
  const doc = readCard(cardDir);
  if (doc === null) return { error: `${cardDir}: no card.md` };
  const info = informationOf(doc);
  if (!info || !info.fields.length) return { error: `${cardDir}: card.md has no \`## Information\` with fields` };
  const pw = playwright();
  if (!pw) return { error: 'Playwright is not installed in this repo: `npm i -D playwright` and `npx playwright install chromium`.' };
  const main = info.decisions[0]?.id ?? 'D1';
  const browser = trackBrowser(await pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch()), { tool: 'ia-check' });
  const problems = [];
  try {
    for (const viewport of VIEWPORTS) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(400);
      const ask = { labels: info.fields.map((f) => f.label), words: info.signals.flatMap((s) => s.words) };
      const seen = await page.evaluate(locate, ask);
      problems.push(...findings(info.fields, seen.fields, viewport, main), ...signalFindings(info, seen, viewport));
      if (viewport.width >= KEPT_FROM && await page.evaluate(() => document.documentElement.scrollHeight > 2 * innerHeight)) {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(200);
        problems.push(...kept(info.fields, (await page.evaluate(locate, ask)).fields, viewport, main));
      }
      await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
      await page.waitForTimeout(200);
      problems.push(...pageFindings(await page.evaluate(measurePage, { touchMin: TOUCH_MIN, touchBelow: TOUCH_BELOW }), viewport));
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(100);
      const m = await page.evaluate(measureProduct);
      for (const r of informationRows(m, viewport.width).filter((x) => INFORMATION_ROWS.includes(x.rule) && !x.pass)) problems.push(`${viewport.width} px · ${r.rule}: ${r.detail.join('; ')}`);
      await page.close();
    }
  } finally {
    await closeBrowser(browser);
  }
  return { problems };
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const [cardDir, url = process.env.APP_URL] = args;
  if (!cardDir || !url || process.argv.includes('--help')) {
    console.log('ia-check.mjs specs/<card> [<url>]   (without <url>: APP_URL of the environment)');
    process.exit(cardDir && url ? 0 : 2);
  }
  const r = await check(cardDir, url).catch((e) => ({ error: e.message }));
  if (r.error) { console.error(r.error); process.exit(2); }
  if (!r.problems.length) { console.log(`The screen shows ## Information as planned at ${VIEWPORTS.map((v) => v.width).join(' and ')} px.`); process.exit(0); }
  console.log(`${r.problems.length} to fix:`);
  for (const p of r.problems) console.log(`- ${p}`);
  process.exit(1);
}
