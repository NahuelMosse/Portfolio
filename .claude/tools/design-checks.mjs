// design-checks.mjs: the measures design-round.mjs adds to a round, each in a page or a browser step plus a pure rule:
// dead clicks (a sweep that activates every control), the composition of each viewport frame, image integration and the palette.
// Page functions run in the browser (`page.evaluate`): each lives in `page/<name>.js` (loaded by page-fn.mjs), takes its numbers as arguments and captures nothing.
import { join } from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pageFn } from './page-fn.mjs';

// Ranges of `.claude/reference/composition.md`, calibrated on 49 Awwwards winners, 2025-2026. The first two frames are the strict ones: they carry the first look.
export const FRAME_MAX = 12;
export const COMPOSITION = {
  compact: { focal: [0.18, 0.44], competing: 3, axes: [2, 5], elements: [4, 17], empty: 0.7 },
  wide: { focal: [0.12, 0.6], competing: 3, axes: [2, 9], elements: [5, 24], empty: 0.7 },
  strict: { focal: [0.15, 0.6], empty: 0.7 },
};
export const VOID_EMPTY = 0.7;
export const PASTED_MARGIN = 24;
export const DPR = 2;
export const SWEEP_WAIT_MS = 1000;
export const SWEEP_SETTLE_MS = 5000;
export const SWEEP_MAX = 60;
export const SWEEP_BASELINE_MS = 400;

const swept = (width) => width < 600 || width >= 1200;
export const sweepsWidth = swept;

// The intent of a section family, declared as `intent:` in the `## Look` of the card. Under one, focal share, competing elements, axes and
// element count are reported and never flagged: a collage, a statement, a grid of equals or pinned full-bleed media break them on purpose.
export const INTENTS = ['collage', 'statement', 'grid', 'pinned-media'];
export const loadIntent = (arg) => {
  if (!arg) return null;
  if (INTENTS.includes(arg)) return arg;
  const look = readFileSync(arg, 'utf8').split(/^## /m).find((x) => /^Look\b/.test(x));
  const v = look?.match(/^\s*[-*]?\s*intent:\s*([\w-]+)/im)?.[1].toLowerCase();
  return INTENTS.includes(v) ? v : null;
};
const REPORT_ONLY = ['focal', 'competing', 'axes', 'elements'];

// A canvas is blank when the pixels painted over it vary by this much or less (per-channel standard deviation).
export const UNIFORM_SD = 1.5;

export const pickCta = pageFn('pick-cta');

export const collectClickables = pageFn('collect-clickables');

// Every scroller, not only the page: an inner container with smooth scrolling would still be moving when the click lands.
const INSTANT_SCROLL = 'html,html *{scroll-behavior:auto!important}';

const centerOf =(page, i) => page.evaluate(pageFn('center-of-control'), i);

const mark = (page, i, on) => page.evaluate(pageFn('mark-control'), [i, on ? 'red' : '']).catch(() => {});

const startProbe = pageFn('start-click-probe');

const endBaseline = pageFn('end-click-baseline');

const readEffect = pageFn('read-click-effect');

const trackControls = pageFn('track-controls');

const movedControl = pageFn('moved-control');

// Browser step: taps (touch) or clicks every control and waits up to SWEEP_WAIT_MS for an effect: a new URL, a DOM mutation
// the page does not make by itself (measured in a baseline window before the click), a clipboard write, a custom property, a new animation, focus on another element, a scroll, a dialog or a popup, or a change in the control's own attributes or text. A control with no effect yet while a request is pending is judged only after the requests end (at most SWEEP_SETTLE_MS). After each click it waits for the page's fetch and xhr requests to end and closes an open `role=dialog`, so the next click lands on the page and not on a sheet. Before that close it asks whether the click moved the control or one around it (`page/track-controls.js`, `page/moved-control.js`). Returns { checked, dead: [{ selector, width, reason, capture }], moved: [{ selector, dx, dy, click, width }] }.
export const sweepDeadClicks = async (ctx, page, url, { width, touch, dir }) => {
  const dead = []; const moved = [];
  let dialogs = 0; let popups = 0;
  page.on('dialog', (d) => { dialogs++; d.dismiss().catch(() => {}); });
  ctx.on('page', (p) => { if (p !== page) { popups++; p.close().catch(() => {}); } });
  await page.addStyleTag({ content: INSTANT_SCROLL }).catch(() => {});
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  let list = await page.evaluate(collectClickables);
  const capDir = join(dir, 'dead-clicks');
  const capture = async (item) => {
    mkdirSync(capDir, { recursive: true });
    const file = join(capDir, `dc-${String(dead.length + 1).padStart(2, '0')}.png`);
    await centerOf(page, item.i).catch(() => {});
    await mark(page, item.i, true);
    await page.screenshot({ path: file }).catch(() => {});
    await mark(page, item.i, false);
    return file;
  };
  // A Set, not a counter: a request opened before the sweep that ends during it does not cancel out the one a click opened.
  const counted = (r) => ['fetch', 'xhr', 'document'].includes(r.resourceType());
  const open = new Set();
  page.on('request', (r) => { if (counted(r)) open.add(r); });
  const done = (r) => open.delete(r);
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  // What a click leaves behind: a modal sheet over the next control and a server action still answering. The next click waits for
  // the requests to end (at most SWEEP_SETTLE_MS) and a `role=dialog` is closed, with Escape and then its own close button.
  const dialogOpen = () => page.evaluate(pageFn('dialog-open')).catch(() => false);
  const requestsEnd = async () => { for (let t = 0; t < SWEEP_SETTLE_MS && open.size > 0; t += 50) await page.waitForTimeout(50); };
  const settle = async () => {
    if (!(await dialogOpen())) return;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
    if (!(await dialogOpen())) return;
    await page.evaluate(pageFn('close-dialog')).catch(() => {});
    await page.waitForTimeout(250);
  };
  let checked = 0;
  for (let k = 0; k < list.length && checked < SWEEP_MAX; k++) {
    const item = list[k];
    if (item.verdict === 'ok') { checked++; continue; }
    if (item.verdict === 'dead') { checked++; dead.push({ selector: item.selector, width, reason: item.reason, capture: await capture(item) }); continue; }
    checked++;
    // A control a repaint removed since the list was read has nothing to click: it is skipped, the round goes on.
    const center = await centerOf(page, item.i).catch(() => null);
    if (!center) continue;
    const { x, y } = center;
    if (!touch) { await page.mouse.move(x, y); await page.waitForTimeout(250); }
    const before = await page.evaluate(startProbe, item.i);
    await page.evaluate(trackControls, [item.i, false]);
    await page.waitForTimeout(SWEEP_BASELINE_MS);
    await page.evaluate(endBaseline);
    await page.evaluate(trackControls, [item.i, true]);
    const d0 = dialogs; const p0 = popups;
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    let effect = false;
    for (let t = 0; t < SWEEP_WAIT_MS && !effect; t += 50) {
      await page.waitForTimeout(50);
      if (dialogs > d0 || popups > p0 || page.url() !== before.href) { effect = true; break; }
      effect = await page.evaluate(readEffect, item.i).catch(() => true);
    }
    if (!effect && open.size > 0) {
      await requestsEnd();
      await page.waitForTimeout(100);
      effect = dialogs > d0 || popups > p0 || page.url() !== before.href || await page.evaluate(readEffect, item.i).catch(() => true);
    }
    if (!effect && item.verdict !== 'choose') dead.push({ selector: item.selector, width, reason: item.native ? 'no effect within 1 s' : 'pointer without handler', capture: await capture(item) });
    await requestsEnd();
    // A dialog over the page is another place to look at. A page the click took away has nothing to compare.
    const shift = await dialogOpen() ? null : await page.evaluate(movedControl, item.i).catch(() => null);
    if (shift) moved.push({ ...shift, click: item.selector, width });
    await settle();
    if (page.url().split('#')[0] !== before.href.split('#')[0]) {
      await page.goto(url, { waitUntil: 'load', timeout: 15000 }).catch(() => {});
      await page.addStyleTag({ content: INSTANT_SCROLL }).catch(() => {});
      list = await page.evaluate(collectClickables);
    }
  }
  return { checked, dead, moved };
};

export const measureFrame = pageFn('measure-frame');

// Pure: what a frame breaks, as { rule, text }. `index` 0 and 1 use the strict ranges.
const frameBreaks = (m, width, index) => {
  const c = width < 600 ? COMPOSITION.compact : COMPOSITION.wide;
  const strict = index < 2;
  const focal = strict ? COMPOSITION.strict.focal : c.focal;
  const emptyMax = strict ? COMPOSITION.strict.empty : c.empty;
  const out = [];
  if (m.focalShare < focal[0]) out.push({ rule: 'focal', text: `focal ${Math.round(m.focalShare * 100)}% under ${Math.round(focal[0] * 100)}%` });
  if (m.focalShare > focal[1]) out.push({ rule: 'focal', text: `focal ${Math.round(m.focalShare * 100)}% over ${Math.round(focal[1] * 100)}%` });
  if (m.competing > c.competing) out.push({ rule: 'competing', text: `${m.competing} compete (max ${c.competing})` });
  if (m.axes < c.axes[0] || m.axes > c.axes[1]) out.push({ rule: 'axes', text: `${m.axes} axes (${c.axes[0]}-${c.axes[1]})` });
  if (m.n < c.elements[0] || m.n > c.elements[1]) out.push({ rule: 'elements', text: `${m.n} elements (${c.elements[0]}-${c.elements[1]})` });
  if (m.empty > emptyMax) out.push({ rule: 'empty', text: `${Math.round(m.empty * 100)}% empty (max ${Math.round(emptyMax * 100)}%)` });
  return out;
};
// With an `intent`, focal, competing, axes and elements are not flags: `frameReports` lists them. The composition ranges are a landing's: with the `product` kind there are none.
export const frameFlags = (m, width, index, intent = null) => intent === 'product' ? [] : frameBreaks(m, width, index).filter((b) => !(intent && REPORT_ONLY.includes(b.rule))).map((b) => b.text);
export const frameReports = (m, width, index, intent = null) => (intent && intent !== 'product' ? frameBreaks(m, width, index).filter((b) => REPORT_ONLY.includes(b.rule)).map((b) => b.text) : []);

export const isVoidFrame = (m, width) => m.empty > VOID_EMPTY && m.focalShare < (width < 600 ? COMPOSITION.compact : COMPOSITION.wide).focal[0];

export const frameTable = (frames) => [
  '  frame  y     focal  kind   compete  axes  elements  empty  flags',
  ...frames.map((f) => `  ${String(f.frame).padEnd(5)}  ${String(f.y).padEnd(4)}  ${`${Math.round(f.focalShare * 100)}%`.padEnd(5)}  ${f.focalKind.padEnd(5)}  ${String(f.competing).padEnd(7)}  ${String(f.axes).padEnd(4)}  ${String(f.n).padEnd(8)}  ${`${Math.round(f.empty * 100)}%`.padEnd(5)}  ${[...f.flags, ...(f.reported ?? []).map((r) => `report: ${r}`)].join('; ') || '-'}`),
];

export const measureLayout = pageFn('measure-layout');

// Pure: the rows of the desktop composition. The hero of a wide window (1200 or more) spans half the width or more; of the sections
// that exist at both widths, two or more change their number of columns from the phone to the desktop (a stretched phone changes none).
export const HERO_SPAN_MIN = 0.5;
export const SECTIONS_RECOMPOSED_MIN = 2;
export const layoutHeroRows = (layout, width) => {
  if (!layout?.hero?.n || width < 1200 || (layout.sections?.length ?? 0) < 3) return [];
  const pct = Math.round(layout.hero.span * 100);
  return [{ rule: 'desktop hero span', value: `${pct}%`, range: `the hero content spans ${Math.round(HERO_SPAN_MIN * 100)}% of the width or more (widest block ${Math.round(layout.hero.widest * 100)}%)`, pass: layout.hero.span >= HERO_SPAN_MIN, detail: [`first-viewport blocks: ${layout.hero.n}`] }];
};
export const crossWidthRows = (widths) => {
  const parse = (k) => Number(k.split('x')[0]);
  const withLayout = Object.entries(widths).filter(([, w]) => w.layout?.sections?.length).map(([k, w]) => [parse(k), k, w.layout]);
  const wide = withLayout.filter(([w]) => w >= 1200).sort((a, b) => b[0] - a[0])[0];
  const phone = withLayout.filter(([w]) => w < 600).sort((a, b) => a[0] - b[0])[0];
  if (!wide || !phone) return [];
  const n = Math.min(wide[2].sections.length, phone[2].sections.length);
  if (n < 3) return [];
  const changed = []; const same = [];
  for (let i = 0; i < n; i++) {
    const [d, p] = [wide[2].sections[i], phone[2].sections[i]];
    (d.cols !== p.cols ? changed : same).push(`${d.name} ${p.cols} to ${d.cols} columns`);
  }
  return [{ rule: 'desktop composition: sections recomposed from 390', value: `${changed.length} of ${n}`, range: `${SECTIONS_RECOMPOSED_MIN} or more sections with another number of columns at ${wide[1]} than at ${phone[1]}`, pass: changed.length >= SECTIONS_RECOMPOSED_MIN, detail: same.map((x) => `same: ${x}`), widest: wide[1] }];
};

export const measureImages = pageFn('measure-images');

export const markVisibleAtT0 = pageFn('mark-visible-at-t0');

export const LCP_INIT = pageFn('lcp-init');

// Palette of `.claude/reference/color.md`. Pure color math first, then the page function that reads computed styles, then the rows.
export const CTA_GRAY_DL = 0.15;
export const CTA_CHROMA_DC = 0.08;
export const CTA_HUE_DH = 40;
// Pure: how far two colors are in OKLCH. They separate by lightness, by chroma, or by hue when both have chroma (a lime and a cream
// share a luminance and still differ by chroma). `score` is the best component over its threshold; 1 or more passes.
export const oklchSeparation = (a, b) => {
  const [x, y] = [toOklch(a), toOklch(b)];
  const dL = Math.abs(x.L - y.L); const dC = Math.abs(x.C - y.C);
  const dh = Math.min(Math.abs(x.h - y.h), 360 - Math.abs(x.h - y.h));
  const hue = x.C >= 0.04 && y.C >= 0.04 ? dh / CTA_HUE_DH : 0;
  const score = Math.max(dL / CTA_GRAY_DL, dC / CTA_CHROMA_DC, hue);
  return { dL, dC, dh, score, ok: score >= 1 };
};
export const ACCENT_MAX_OTHER = 2;
export const VARIANT_DL = 0.03;
export const PHOTO_SPREAD = 0.15;
export const PHOTO_MIN_RATIO = 3;
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const toOklch = ([r, g, b]) => {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, Bb), h: ((Math.atan2(Bb, A) * 180) / Math.PI + 360) % 360 };
};
const relLum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const wcagRatio = (a, b) => { const [hi, lo] = [Math.max(relLum(a), relLum(b)), Math.min(relLum(a), relLum(b))]; return (hi + 0.05) / (lo + 0.05); };
// APCA 0.0.98G-4g, signed: positive is dark text on a light background.
export const apcaLc = (fg, bg) => {
  const y = (c) => { const v = (c[0] / 255) ** 2.4 * 0.2126729 + (c[1] / 255) ** 2.4 * 0.7151522 + (c[2] / 255) ** 2.4 * 0.072175; return v < 0.022 ? v + (0.022 - v) ** 1.414 : v; };
  const [yt, yb] = [y(fg), y(bg)];
  if (Math.abs(yb - yt) < 0.0005) return 0;
  if (yb > yt) { const s = (yb ** 0.56 - yt ** 0.57) * 1.14; return s < 0.1 ? 0 : (s - 0.027) * 100; }
  const s = (yb ** 0.65 - yt ** 0.62) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
};
export const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

export const collectPalette = pageFn('collect-palette');

// Pure: the rows of the palette from what `collectPalette` read. A row with no data to measure is left out, never passed.
export const paletteRows = (pal) => {
  const row = (rule, value, range, pass, detail = []) => ({ rule, value, range, pass, detail });
  if (!pal) return [];
  const out = [];
  const fmt = (c) => `${hex(c)} L ${toOklch(c).L.toFixed(2)}`;
  // Colors painted under the text (`paintedTexts`) when the round sampled them; else the computed ones.
  const texts = pal.painted?.length ? pal.painted : (pal.texts ?? []);
  if (pal.primary?.fill) {
    const cta = toOklch(pal.primary.fill);
    const plain = texts.filter((t) => !t.ctl);
    const body = [...plain].sort((a, b) => b.chars - a.chars)[0];
    const sameAs = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 2);
    const gap = (t) => Math.abs(toOklch(t.fg).L - toOklch(t.bg).L);
    // Roles stay apart: a muted text color shares the body's surface and polarity; a light ink on another surface is not muted.
    const polarity = (t) => Math.sign(toOklch(t.fg).L - toOklch(t.bg).L);
    const bodyBg = body && toOklch(body.bg).L;
    const muted = plain.filter((t) => body && !sameAs(t.fg, body.fg) && t.chars >= 8 && polarity(t) === polarity(body) && Math.abs(toOklch(t.bg).L - bodyBg) < 0.15 && !sameAs(t.fg, t.bg)).sort((a, b) => gap(a) - gap(b))[0];
    const adjacent = pal.primary.under ? [['adjacent background', { fg: pal.primary.under }]] : [];
    const pairs = [...adjacent, ['body text', body], ['muted text', muted]].filter(([, t]) => t);
    const seps = pairs.map(([n, t]) => [n, t, oklchSeparation(pal.primary.fill, t.fg)]);
    if (seps.length) out.push(row('palette: CTA separation (OKLCH)', +Math.min(...seps.map((s) => s[2].score)).toFixed(2), `>= 1: ΔL ${CTA_GRAY_DL}, or ΔC ${CTA_CHROMA_DC}, or hue ${CTA_HUE_DH}° (both chromatic) from adjacent background, body and muted text`, seps.every((s) => s[2].ok), [`CTA ${pal.primary.label} fill ${fmt(pal.primary.fill)}`, ...seps.map(([n, t, s]) => `${n} ${fmt(t.fg)}: ΔL ${s.dL.toFixed(2)} ΔC ${s.dC.toFixed(2)} Δh ${Math.round(s.dh)}°`)]));
    const near = (c) => { const k = toOklch(c); const dh = Math.min(Math.abs(k.h - cta.h), 360 - Math.abs(k.h - cta.h)); return k.C > 0.04 && Math.abs(k.L - cta.L) < 0.05 && dh < 12 && Math.abs(k.C - cta.C) < 0.06; };
    if (cta.C > 0.04) {
      const others = pal.controls.filter((c) => !c.primary && [c.fill, c.color, c.border].some((x) => x && near(x)));
      // The accent is reserved only when it also colors non-actions; an accent that is the action color everywhere is valid.
      const nonActions = plain.filter((t) => near(t.fg) && t.chars >= 2);
      out.push(nonActions.length
        ? row('palette: accent reserved', others.length, `<= ${ACCENT_MAX_OTHER} other controls (the accent also colors non-actions)`, others.length <= ACCENT_MAX_OTHER, [...others.map((c) => c.label), ...nonActions.slice(0, 3).map((t) => `non-action ${t.sample}`)])
        : row('palette: accent reserved', others.length, 'n/a: the accent only colors actions', true, others.map((c) => c.label)));
    }
    const surfaces = [...new Map(texts.map((t) => [hex(t.bg), t.bg])).values()];
    const inks = [...new Map(texts.map((t) => [hex(t.fg), t.fg])).values()];
    out.push({ ...row('palette: roles', `${inks.length} text / ${surfaces.length} background`, 'report only: text colors and background colors apart', true, [`text ${inks.slice(0, 8).map(fmt).join(', ')}`, `background ${surfaces.slice(0, 8).map(fmt).join(', ')}`]), report: true });
  }
  if (texts.length) {
    const fails = texts.filter((t) => wcagRatio(t.fg, t.bg) < (t.large ? 3 : 4.5));
    out.push(row('palette: text contrast (WCAG AA)', fails.length, '0 pairs under 4.5:1 (3:1 large)', fails.length === 0, fails.slice(0, 8).map((t) => `${t.sample} ${hex(t.fg)} on ${hex(t.bg)} ${wcagRatio(t.fg, t.bg).toFixed(2)}:1`)));
    const lcs = texts.map((t) => ({ t, lc: apcaLc(t.fg, t.bg) })).sort((a, b) => Math.abs(a.lc) - Math.abs(b.lc));
    out.push(row('palette: APCA Lc (report)', +Math.abs(lcs[0].lc).toFixed(0), 'reported: body >= 75, loose text >= 30', true, lcs.slice(0, 5).map(({ t, lc }) => `${t.sample} ${hex(t.fg)} on ${hex(t.bg)} Lc ${lc.toFixed(0)} (${t.fs}px)`)));
  }
  // Over a photo or a gradient the mean pixel hides the bright patch under a word: the worst tenth of the pixels is what is read.
  const busy = texts.filter((t) => t.lo && t.spread >= PHOTO_SPREAD);
  if (busy.length) {
    const worst = (t) => (wcagRatio(t.fg, t.lo) < wcagRatio(t.fg, t.hi) ? t.lo : t.hi);
    const bad = busy.filter((t) => wcagRatio(t.fg, worst(t)) < PHOTO_MIN_RATIO);
    out.push(row('palette: text over images', bad.length, `0 of ${busy.length} texts under ${PHOTO_MIN_RATIO}:1 against the worst tenth of the pixels behind them (a scrim or a calmer crop)`, bad.length === 0, bad.slice(0, 8).map((t) => `${t.sample} ${hex(t.fg)} on ${hex(worst(t))} ${wcagRatio(t.fg, worst(t)).toFixed(2)}:1`)));
  }
  const vs = (pal.variants ?? []).filter((v) => v.fill);
  if (vs.length >= 2) {
    const ls = vs.map((v) => toOklch(v.fill).L);
    const mean = ls.reduce((a, b) => a + b, 0) / ls.length;
    const off = vs.filter((v, i) => Math.abs(ls[i] - mean) > VARIANT_DL);
    out.push(row('palette: variant CTA fills', +(Math.max(...ls) - Math.min(...ls)).toFixed(2), `each within ±${VARIANT_DL} L of the mean`, off.length === 0, vs.map((v) => `${v.name} ${fmt(v.fill)}${off.includes(v) ? ' (off)' : ''}`)));
  }
  return out;
};

export const collectTextBoxes = pageFn('collect-text-boxes');

// Pure: the typography numbers of the first viewport from `collectTextBoxes`. The display is the block with the largest font size among
// the blocks that paint at least a word (two characters, 600 px2), ties by painted area: a long small paragraph never outranks a headline,
// and a screen-reader copy or a small `h1` over a huge drawn headline never stands in for it.
export const typographyOf = ({ boxes, bodyPx, bodyEm }) => {
  const round = (v, d) => (v == null ? null : +v.toFixed(d));
  const blocks = new Map();
  // A run at exactly opacity 0 is a decoy copy; one barely above 0 is an entrance that has not played yet and still counts.
  const painted = boxes.filter((b) => b.alpha > 0);
  for (const b of painted) {
    const o = blocks.get(b.g) ?? { area: 0, fs: 0, chars: 0, b };
    o.area += b.area; o.chars += b.chars; o.fs = Math.max(o.fs, b.fs); if (b.fs >= o.b.fs) o.b = b; blocks.set(b.g, o);
  }
  const all = [...blocks.values()];
  const real = all.filter((o) => o.chars >= 2 && o.area >= 600);
  const late = (o) => o.b.alpha < 0.05;
  const best = (real.length ? real : all).sort((x, y) => y.fs - x.fs || y.area - x.area)[0];
  const sizes = [...new Set(painted.map((b) => Math.round(b.fs)))].sort((a, b) => a - b);
  return {
    displayPx: best ? best.b.fs : null, ratio: round(best && best.b.fs / bodyPx, 2), displayLineHeight: round(best && best.b.lh, 3), displayTrackingEm: round(best && best.b.em, 3),
    displaySample: best?.b.sample ?? null, displayLate: Boolean(best && late(best)), bodyTrackingEm: round(bodyEm, 3), sizes, sizeCount: sizes.length,
  };
};

// Pure: the (ink, surface) pairs of the painted texts, merged by color. `bgs` are the pixels measured under each box; the ink is
// composited with its own opacity over them. A box with no measured pixel is left out, never guessed.
export const paintedPairs = (boxes, bgs, ranges = []) => {
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const byKey = new Map();
  boxes.forEach((b, i) => {
    if (b.chars < 2 || b.alpha < 0.05 || !bgs[i]) return;
    const bg = bgs[i]; const fg = over([b.color[0], b.color[1], b.color[2], b.color[3] * b.alpha], bg);
    const large = b.fs >= 24 || (b.fs >= 18.66 && b.bold);
    const key = `${fg.map(Math.round)}|${bg.map(Math.round)}|${large}`;
    const o = byKey.get(key) ?? { fg, bg, fs: b.fs, large, chars: 0, ctl: b.ctl, sample: b.sample };
    const r = ranges[i];
    if (r && (o.spread ?? -1) < r.spread) Object.assign(o, { lo: r.lo, hi: r.hi, spread: r.spread });
    o.chars += b.chars; byKey.set(key, o);
  });
  return [...byKey.values()];
};
export const mergePainted = (lists) => {
  const byKey = new Map();
  for (const t of lists.flat()) {
    const key = `${t.fg.map(Math.round)}|${t.bg.map(Math.round)}|${t.large}`;
    const o = byKey.get(key);
    if (o) { o.chars += t.chars; if ((o.spread ?? -1) < (t.spread ?? -1)) Object.assign(o, { lo: t.lo, hi: t.hi, spread: t.spread }); } else byKey.set(key, { ...t });
  }
  return [...byKey.values()].slice(0, 300);
};

export const sampleUnder = pageFn('sample-under');

export const sampleRange = pageFn('sample-range');

export const pixelSpread = pageFn('pixel-spread');

// Browser step: the text of the current viewport with the pixels painted under it. The text is made transparent for one screenshot, so what
// is measured is the surface (image, video, gradient, a pinned layer) and not a color guessed from the ancestors.
export const paintedTexts = async (page) => {
  await page.evaluate(pageFn('settle-animations'));
  const { boxes } = await page.evaluate(collectTextBoxes);
  const live = boxes.filter((b) => b.chars >= 2 && b.alpha >= 0.05);
  if (!live.length) return [];
  await page.evaluate(pageFn('hide-text'));
  let png;
  try { png = await page.screenshot({ type: 'png' }); } finally { await page.evaluate(pageFn('show-text')); }
  const arg = { b64: png.toString('base64'), boxes: live.map((b) => [b.l, b.t, b.r, b.b]), scale: 1 };
  const bgs = await page.evaluate(sampleUnder, arg);
  const ranges = await page.evaluate(sampleRange, arg).catch(() => []);
  return paintedPairs(live, bgs, ranges);
};

export const visibleCanvases = pageFn('visible-canvases');

// Browser step: each visible canvas as painted (a screenshot of its box, so WebGL counts), with how much its pixels vary.
export const sampleCanvases = async (page, when) => {
  const out = [];
  for (const c of (await page.evaluate(visibleCanvases)).slice(0, 6)) {
    const png = await page.screenshot({ type: 'png', clip: { x: c.l, y: c.t, width: c.w, height: c.h } }).catch(() => null);
    if (!png) continue;
    const sd = await page.evaluate(pixelSpread, png.toString('base64'));
    out.push({ when, label: c.label, sd: +sd.toFixed(2), blank: sd < UNIFORM_SD });
  }
  return out;
};

export const measureTextOverCanvas = pageFn('measure-text-over-canvas');

// Pure: the rows of the text-over-canvas samples (`{ when, canvases, overlaps, unread }`, one per moment measured); no canvas, no row.
// An unread canvas is its own row, `could not run`: not a pass and not a count of 0.
export const overlapRows = (samples) => {
  if (!samples?.some((s) => s.canvases)) return [];
  const rows = [];
  const found = samples.flatMap((s) => s.overlaps.map((o) => `${s.when} · ${o.canvas} · «${o.text}»`));
  rows.push({ rule: 'text over canvas', value: `${found.length} overlaps`, range: '0: no DOM text over what a canvas paints', pass: found.length === 0, detail: found });
  const unread = samples.flatMap((s) => s.unread.map((o) => `${s.when} · ${o.canvas} · «${o.text}» · ${o.reason}`));
  if (unread.length) rows.push({ rule: 'text over canvas (pixels)', value: 'could not run', range: 'canvas pixels readable', pass: false, couldNot: true, detail: unread });
  return rows;
};

// Pure: the row of the canvas samples; no canvas, no row.
export const canvasRows = (samples) => {
  if (!samples?.length) return [];
  const blank = samples.filter((s) => s.blank);
  return [{ rule: 'canvas-nonblank', value: `${blank.length} blank of ${samples.length} samples`, range: `0 uniform canvases (sd < ${UNIFORM_SD}) at t0+2 s and after a scroll`, pass: blank.length === 0, detail: blank.map((s) => `${s.label} · ${s.when} · sd ${s.sd}`) }];
};

// The brand sheet of a card. Four kinds: `brand.json` (`fonts`, `wordmark`, `palette`, `icon`, `voice`; its `palette` gives the colors),
// the direction the taste skill dealt for a page (`direction.json`: `type` and `palette`) or for an app screen (`kind: app`, `style.tokens`),
// and a Markdown file, whose `## Brand` block gives `fonts:` (and its colors, the hex of its lines, when there is no front matter) and whose
// front matter, in a DESIGN.md, gives the colors under a `colors:` map (at any depth, `theme: colors:` too) and the `fontFamily` of each type style.
// `actions` are the colors a primary action may take: the dealt accent, or the DESIGN.md colors whose key path names primary, accent,
// brand, cta or action and no state, text or on-color segment (a terracotta CTA is not Airbnb's error red; `brand-pink` is a brand color).
const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
const hex6 = (h) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join('')}` : h);
const hexesIn = (v) => [...new Set((JSON.stringify(v ?? null).match(HEX) ?? []).map(hex6))];
const firstFamily = (stack) => String(stack).replace(/^\s*\[|\]\s*$/g, '').split(',')[0].trim().replace(/^["'`]+|["'`]+$/g, '');
const ACTION_SEGMENT = /^(?:primary|accent|brand|cta|action)$/i;
const NOT_BACKGROUND_SEGMENT = /^(?:text|ink|on|foreground|fg|border|outline|stroke|icon)$/i;
const NOT_ACTION_SEGMENT =/^(?:error|danger|destructive|disabled|text|ink|on|foreground|fg|muted|subtle|border|outline|bg|background|surface|hover|active|pressed|focus|light|lighter|dark|darker)$/i;
// The colors of a YAML front matter with their key paths (`colors.primary.base`), read by indentation.
const frontColors = (front) => {
  const stack = []; const out = [];
  for (const line of front.split(/\r?\n/)) {
    const m = line.match(/^(\s*)(?:-\s+)?["']?([\w.-]+)["']?\s*:\s*(.*)$/);
    if (!m) continue;
    const indent = m[1].length;
    while (stack.length && stack.at(-1).indent >= indent) stack.pop();
    const path = [...stack.map((s) => s.key), m[2]];
    const value = m[3].replace(/(?:^|\s+)#\s.*$/, '').trim();
    if (!value) { stack.push({ indent, key: m[2] }); continue; }
    if (!path.slice(0, -1).some((k) => /^(?:colou?rs|palette)$/i.test(k))) continue;
    for (const h of value.match(HEX) ?? []) out.push({ path, hex: hex6(h) });
  }
  return out;
};
// sha256 of the sheet's text with line endings normalised: the round records it, the gate hashes the sheet again.
export const sheetHashOf = (file) => createHash('sha256').update(readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n')).digest('hex');
const tokensSheet = (t) => ({ fonts: [...new Set([t.font?.family, t.font?.second && firstFamily(t.font.second)].filter(Boolean))], colors: hexesIn([t.ground, t.surface, t.raised, t.active, t.text, t.muted, t.accent]), actions: hexesIn([t.accent]), backgrounds: hexesIn([t.ground, t.surface, t.raised, t.active]) });
export const loadBrand = (file) => {
  const raw = readFileSync(file, 'utf8').replace(/^﻿/, '');
  if (/\.json$/i.test(file)) {
    const b = JSON.parse(raw);
    if (b.kind === 'app' && b.style?.tokens) {
      // A screen that follows prefers-color-scheme paints either theme: the sheet is the union of tokens, light and dark.
      const sheets = [b.style.tokens, b.style.light, b.style.dark].filter((t) => t && typeof t === 'object').map(tokensSheet);
      const union = (key) => [...new Set(sheets.flatMap((s) => s[key]))];
      return { fonts: union('fonts'), colors: union('colors'), actions: union('actions'), backgrounds: union('backgrounds') };
    }
    if (b.palette && b.type) {
      const p = b.palette;
      return { fonts: [...new Set([b.type.display?.family, b.type.text?.family].filter(Boolean))], colors: hexesIn([p.bg, p.surface, p.ink, p.muted, p.accent, p.accentInk, p.fields]), actions: hexesIn([p.accent]), backgrounds: hexesIn([p.bg, p.surface, (p.fields ?? []).map((f) => f?.bg)]) };
    }
    const fonts = [b.wordmark?.font, b.text, ...(b.fonts ?? [])].filter(Boolean);
    const colors = hexesIn(b.palette ?? {});
    return colors.length ? { fonts, colors } : { fonts };
  }
  const front = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const block = raw.split(/^## /m).find((x) => /^Brand\b/.test(x));
  const found = frontColors(front);
  // One colour per line, `name: #hex` or `- name #hex · role`; a line that says it is the primary action, or text, holds that role whatever its name.
  if (!found.length && block) for (const [, keyed, listed, rest] of block.matchAll(/^[ \t]*(?:([^:#\r\n]+?)[ \t]*:|[-*][ \t]+([^:#\r\n]+?)[ \t]*(?=#))(.*)$/gm)) {
    const words = (keyed ?? listed).replace(/^[-*][ \t]*/, '').replace(/[`*]/g, '').trim().split(/\s+/);
    for (const h of rest.match(HEX) ?? []) found.push({ path: ['palette', ...words], hex: hex6(h), action: /\b(?:primary action|cta)\b/i.test(rest), text: /\btext\b/i.test(rest) });
  }
  // A DESIGN.md with no front matter (the Spotify template) lists its colours as `- **Name** (`#hex`): role` bullets under a Color heading.
  if (!found.length) {
    const section = raw.match(/^## [^\n]*colou?r[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/im)?.[1] ?? '';
    for (const m of section.matchAll(/^\s*[-*]\s+\*\*([^*]+)\*\*\s*\(`?(#(?:[0-9a-f]{6}|[0-9a-f]{3}))`?\)\s*:?\s*(.*)$/gim)) found.push({ path: ['palette', ...m[1].trim().split(/\s+/), ...(/^primary\b/i.test(m[3]) ? ['primary'] : [])], hex: hex6(m[2]) });
  }
  const colors = [...new Set(found.map((c) => c.hex))];
  const segmentsOf = (path) => path.flatMap((k) => k.split(/[-_.]/)).filter(Boolean);
  const actions = [...new Set(found.filter(({ path, action }) => action || (segmentsOf(path).some((s) => ACTION_SEGMENT.test(s)) && !segmentsOf(path).some((s) => NOT_ACTION_SEGMENT.test(s)))).map((c) => c.hex))];
  const backgrounds = [...new Set(found.filter(({ path, text }) => !text && !segmentsOf(path).some((s) => NOT_BACKGROUND_SEGMENT.test(s))).map((c) => c.hex))];
  const stacks = [...front.matchAll(/^\s*fontFamily:\s*(.+)$/gm)].map((m) => firstFamily(m[1].trim().replace(/^"|"$/g, '')));
  if (!front) stacks.push(...[...(raw.match(/^#{2,3} Font Families[^\n]*\n([\s\S]*?)(?=^#{2,3} |(?![\s\S]))/im)?.[1] ?? '').matchAll(/^\s*[-*]\s+\*\*[^*]+\*\*\s*:\s*`([^`]+)`/gm)].map((m) => m[1]));
  const line = block?.match(/^\s*[-*]?\s*fonts:\s*(.+)$/im);
  const fonts = line ? line[1].split(',').map((f) => f.trim().replace(/^["'`]|["'`]$/g, '')).filter(Boolean) : [...new Set(stacks)];
  return colors.length ? { fonts, colors, ...(actions.length ? { actions } : {}), ...(backgrounds.length && backgrounds.length < colors.length ? { backgrounds } : {}) } : { fonts };
};

export const collectFonts = pageFn('collect-fonts');

// Pure: the brand rows. With a brand sheet, a family outside its fonts fails; with no sheet, or a sheet with no fonts, the fonts are only reported.
// A sheet with colors also holds the primary action and the page background to them: a model left to choose its own palette returns the
// same default on every project (a cream canvas, a terracotta action), whatever the business.
// The action may sit over a translucent layer: it is held to 0.06 OKLab. On a light background what reads is the tint, not the lightness:
// it is held to 0.008 of OKLab chroma and 0.03 of lightness (a cream #fbf4ea is 0.015 of tint from the gray #f7f7f7; #fffdf8 is 0.007 from white).
export const BRAND_COLOR_DE = { action: 0.06, backgroundTint: 0.008, backgroundL: 0.03 };
const oklab = (rgb) => { const k = toOklch(rgb); const r = (k.h * Math.PI) / 180; return [k.L, k.C * Math.cos(r), k.C * Math.sin(r)]; };
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const gapTo = (rgb, h) => { const a = oklab(rgb); const b = oklab(rgbOf(h)); return { h, d: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), dL: Math.abs(a[0] - b[0]), tint: Math.hypot(a[1] - b[1], a[2] - b[2]) }; };
const inSheet = { action: (g) => g.d <= BRAND_COLOR_DE.action, background: (g) => g.tint <= BRAND_COLOR_DE.backgroundTint && g.dL <= BRAND_COLOR_DE.backgroundL };
const nearestBrand = (rgb, colors, role) => colors.map((h) => gapTo(rgb, h)).sort((a, b) => (inSheet[role](b) - inSheet[role](a)) || a.d - b.d)[0];
export const brandRows = (fonts, brand, palette = null) => {
  if (!fonts?.length) return [];
  const row = (rule, value, range, pass, detail = [], report = false) => ({ rule, value, range, pass, detail, ...(report ? { report: true } : {}) });
  const used = fonts.map((f) => `${f.family} x${f.count} (${f.sample})`);
  const out = [];
  if (!brand?.fonts?.length) out.push(row('brand: fonts', fonts.length, 'report only: no brand sheet with fonts', true, used, true));
  else {
    const allowed = brand.fonts.map((f) => f.toLowerCase());
    const off = fonts.filter((f) => !allowed.includes(f.family.toLowerCase()));
    out.push(row('brand: fonts in the brand sheet', off.length, `0 families outside ${brand.fonts.join(', ')}`, off.length === 0, off.map((f) => `${f.family} x${f.count} (${f.sample})`)));
  }
  if (brand?.colors?.length && palette) {
    const texts = palette.painted?.length ? palette.painted : (palette.texts ?? []);
    const body = [...texts].filter((t) => !t.ctl).sort((a, b) => b.chars - a.chars)[0];
    const roles = [['primary action', palette.action ?? palette.primary?.fill, 'action', `<= ${BRAND_COLOR_DE.action} OKLab from an action color of the sheet`],
      ['page background', body?.bg, 'background', `tint <= ${BRAND_COLOR_DE.backgroundTint} and lightness <= ${BRAND_COLOR_DE.backgroundL} from a background color of the sheet`]].filter(([, c]) => c);
    for (const [name, c, role, range] of roles) {
      const own = role === 'action' ? brand.actions : brand.backgrounds;
      const n = nearestBrand(c, own?.length ? own : brand.colors, role);
      out.push(row(`brand: ${name} color in the brand sheet`, +(role === 'action' ? n.d : n.tint).toFixed(3), range, inSheet[role](n), [`${name} ${hex(c)}, nearest ${n.h} (ΔL ${n.dL.toFixed(3)}, tint ${n.tint.toFixed(3)})`]));
    }
  }
  return out;
};

// A product screen (`ref-kind: product` in `## Look`: a dashboard, a list, a tool) is read by another class than a landing: the ranges of
// `COMPOSITION` (a focal element, few elements) break on a dense board and pass a tidy pile of cards. The numbers come from 9 public product
// pages measured at 1440 (reference/modern-interface.md rules 2, 7 and 9; rules of the study in the critic's rubric). `hues` counts 30° buckets of
// saturated color: one accent and the three states (ok, warning, error). A glass or gradient surface is allowed only when `## Look` declares it.
export const PRODUCT = { span: 0.85, spanFrom: 1200, cardNest: 2, rowCards: 0, hues: 4, blur: 0, gradients: 0, dated: 0, tabular: 0.9, numeralsMin: 6, rightAlign: 0.9, cellsMin: 4, divRows: 0, firstView: 8, firstViewNarrow: 4, spaceGrid: 0.8, spaceTop: 0.85, spaceFrom: 8 };
// The rows about how the information is laid out (the gate's `ia:` line fails on them); the others are the designer's.
export const INFORMATION_ROWS = ['product: numbers right-aligned', 'product: table built of divs', 'product: data in the first viewport', 'product: spacing scale'];
export const CHROME_KINDS = ['glass', 'gradient'];
export const PRODUCT_KINDS = ['product'];
// `--kind product`, or the card: `ref-kind: product` (and `brand-chrome: glass, gradient` when the brand itself is glass or a gradient).
export const loadProduct = (arg) => {
  if (!arg) return null;
  if (PRODUCT_KINDS.includes(arg)) return { chrome: [] };
  const look = readFileSync(arg, 'utf8').split(/^## /m).find((x) => /^Look\b/.test(x));
  if (!PRODUCT_KINDS.includes(look?.match(/^\s*[-*]?\s*ref-kind:\s*([\w-]+)/im)?.[1].toLowerCase())) return null;
  const chrome = look.match(/^\s*[-*]?\s*brand-chrome:\s*(.+)$/im)?.[1].toLowerCase().split(/[\s,;]+/).filter((k) => CHROME_KINDS.includes(k)) ?? [];
  return { chrome };
};

// `--kind presentation`, or the card: `ref-kind: presentation` (a slide deck: its slides are captured at their final step, and the landing rules do not apply).
export const loadPresentation = (arg) => {
  if (!arg) return false;
  if (arg === 'presentation') return true;
  const look = readFileSync(arg, 'utf8').split(/^## /m).find((x) => /^Look\b/.test(x));
  return look?.match(/^\s*[-*]?\s*ref-kind:\s*([\w-]+)/im)?.[1].toLowerCase() === 'presentation';
};

export const measureProduct = pageFn('measure-product');

// Pure: the PRODUCT rows from what `measureProduct` read. `look` is `loadProduct`'s result: the chrome kinds the brand declares are allowed.
export const productRows = (m, width, look = { chrome: [] }) => {
  if (!m) return [];
  const row = (rule, value, range, pass, detail = []) => ({ rule, value, range, pass, detail });
  const out = [];
  if (width >= PRODUCT.spanFrom) {
    const pct = Math.round(m.span * 100);
    out.push(row('product: content span', `${pct}%`, `span ${Math.round(PRODUCT.span * 100)}% or more of the width${m.sidebar ? ` beside the ${m.sidebar} px sidebar` : ''}`, m.span >= PRODUCT.span, [`span ${pct}% under ${Math.round(PRODUCT.span * 100)}%`]));
  }
  out.push(
    row('product: card in card', m.cardNest, `depth ${PRODUCT.cardNest} or less (${m.cardCount} boxes with a fill or three sides of border)`, m.cardNest <= PRODUCT.cardNest, [`card-in-card depth ${m.cardNest} (max ${PRODUCT.cardNest}) at ${m.nestAt}`]),
    row('product: row as card', m.rowBoxes, `${PRODUCT.rowCards}: a list row is a line with a hairline, not a box`, m.rowBoxes <= PRODUCT.rowCards, [`row-as-card: ${m.rowBoxes} rows with fill or border (${m.rowSample})`]),
    row('product: hues', m.hues, `${PRODUCT.hues} or less: one accent and the states`, m.hues <= PRODUCT.hues, [`${m.hues} hues (max ${PRODUCT.hues})`]),
  );
  const allowed = (kind, n) => (look.chrome.includes(kind) ? `${n} (declared by the brand)` : n);
  out.push(
    row('product: backdrop-filter', allowed('glass', m.blur), `${PRODUCT.blur} unless \`brand-chrome: glass\``, m.blur <= PRODUCT.blur || look.chrome.includes('glass'), [`blur ${m.blur} (max ${PRODUCT.blur})`]),
    row('product: background gradients', allowed('gradient', m.gradients), `${PRODUCT.gradients} unless \`brand-chrome: gradient\``, m.gradients <= PRODUCT.gradients || look.chrome.includes('gradient'), [`gradients ${m.gradients} (max ${PRODUCT.gradients})`]),
  );
  if (m.dated !== undefined) out.push(row('product: dated idioms', m.dated, `${PRODUCT.dated}: no bevelled inset well, gradient bar, segmented meter, glow around a small element or thick ring gauge with a shadow`, m.dated <= PRODUCT.dated, [`dated idioms ${m.dated} (max ${PRODUCT.dated}): ${m.datedSample.join('; ')}`]));
  if (m.numerals >= PRODUCT.numeralsMin) {
    const share = m.tabular / m.numerals;
    out.push(row('product: tabular numerals', `${Math.round(share * 100)}%`, `${Math.round(PRODUCT.tabular * 100)}% or more of ${m.numerals} numerals in \`tabular-nums\` or mono`, share >= PRODUCT.tabular, [`${m.tabular} of ${m.numerals} numerals`]));
  }
  out.push(...informationRows(m, width));
  return out;
};

// A redesign is judged against the screen it replaces: `before` and `after` are the `shape` of `measureProduct` (box positions on a 24 x 24 grid of the
// viewport, and each box's form: radius class, shadow, sides of border), neither of which a new palette or font moves. Passes when the layout moved
// (share of boxes with no same-place box before) or the forms were redistributed (total variation distance of the form counts).
export const REDESIGN = { layout: 0.3, form: 0.2, boxesMin: 3 };
export const redesignRows = (before, after) => {
  if (!before?.layout || !after?.layout || before.layout.length < REDESIGN.boxesMin || after.layout.length < REDESIGN.boxesMin || !before.form?.length || !after.form?.length) return [];
  const kept = after.layout.filter((c) => before.layout.includes(c)).length;
  const layout = 1 - kept / Math.max(before.layout.length, after.layout.length);
  const tally = (list) => list.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map());
  const [b, a] = [tally(before.form), tally(after.form)];
  const keys = new Set([...b.keys(), ...a.keys()]);
  let gap = 0;
  for (const k of keys) gap += Math.abs((b.get(k) ?? 0) / before.form.length - (a.get(k) ?? 0) / after.form.length);
  const form = gap / 2;
  const pc = (x) => Math.round(x * 100);
  return [{ rule: 'redesign: structure changed', value: `layout ${pc(layout)}%, shape ${pc(form)}%`, range: `layout ${pc(REDESIGN.layout)}% or more of the boxes moved, or ${pc(REDESIGN.form)}% or more of the component forms changed`, pass: layout >= REDESIGN.layout || form >= REDESIGN.form, detail: [`layout moved ${pc(layout)}% (min ${pc(REDESIGN.layout)}%), shape changed ${pc(form)}% (min ${pc(REDESIGN.form)}%): palette, fonts and material alone do not make a redesign`] }];
};

// How the information is laid out: numbers aligned down their column, tabular data in a table, the data of the screen in its
// first viewport, and one spacing scale. Measured by `measureProduct`; a reading without these fields gives no row.
export const informationRows = (m, width) => {
  const row = (rule, value, range, pass, detail = []) => ({ rule, value, range, pass, detail });
  const out = [];
  if (!m) return out;
  if ((m.cellNumerals ?? 0) >= PRODUCT.cellsMin) {
    const share = 1 - m.leftNumbers / m.cellNumerals;
    out.push(row('product: numbers right-aligned', `${Math.round(share * 100)}%`, `${Math.round(PRODUCT.rightAlign * 100)}% or more of ${m.cellNumerals} numbers in table cells aligned to the end`, share >= PRODUCT.rightAlign, [`${m.leftNumbers} of ${m.cellNumerals} numbers not at the end of their cell (${m.leftSample})`]));
  }
  if (m.divRows !== undefined) out.push(row('product: table built of divs', m.divRows, `${PRODUCT.divRows}: rows of three or more aligned columns are a <table> (or role=grid) with its column headers`, m.divRows <= PRODUCT.divRows, [`${m.divRows} rows of aligned columns outside a table (${m.divSample})`]));
  if ((m.numeralsDoc ?? 0) >= PRODUCT.firstViewNarrow) {
    const min = Math.min(width >= PRODUCT.spanFrom ? PRODUCT.firstView : PRODUCT.firstViewNarrow, m.numeralsDoc);
    out.push(row('product: data in the first viewport', m.numerals, `${min} or more of the ${m.numeralsDoc} numbers of the page before scrolling`, m.numerals >= min, [`${m.numerals} numbers in the first viewport (min ${min}): a header, a hero or empty space comes before the data`]));
  }
  if ((m.spaces ?? 0) >= 10) {
    const share = m.onGrid / m.spaces; const top = m.topSix / m.spaces;
    out.push(row('product: spacing scale', `${Math.round(share * 100)}% on 4 px, six steps cover ${Math.round(top * 100)}%`, `of the margins, paddings and gaps of ${PRODUCT.spaceFrom} px or more, ${Math.round(PRODUCT.spaceGrid * 100)}% on a 4 px grid and ${Math.round(PRODUCT.spaceTop * 100)}% from its six most used values`, share >= PRODUCT.spaceGrid && top >= PRODUCT.spaceTop, [`off the 4 px grid: ${m.offGrid.join(', ')} px · ${m.spaceValues} distinct values, the six most used cover ${Math.round(top * 100)}%`]));
  }
  return out;
};

// The rows of the round for the sweep, the frames, the images, the palette and the brand fonts (same shape as the other rules).
// `product` (from `measureProduct`) with `look` (from `loadProduct`) swaps the landing rows of composition for the PRODUCT ones.
// `deck` (a presentation) drops the scrolling-page rows too: frames and the hero layout.
export const designRows = ({ sweep, frames, width, images, palette, fonts, brand, canvas, layout, product, look, deck = false, textOver }) => {
  const row = (rule, value, range, pass, detail = []) => ({ rule, value, range, pass, detail });
  const out = [];
  if (sweep) out.push(row('dead clicks', sweep.dead.length, '0', sweep.dead.length === 0, sweep.dead.map((d) => `${d.selector} · ${d.reason} · ${d.width} px · ${d.capture}`)));
  if (sweep?.moved) out.push(row('controls that move under a click', sweep.moved.length, '0', sweep.moved.length === 0, sweep.moved.map((m) => `${m.selector} · dx ${m.dx}, dy ${m.dy} px · ${m.selector === m.click ? 'by its own click' : `by the click on ${m.click}`} · ${m.width} px`)));
  if (frames?.length && !look && !deck) {
    const bad = frames.filter((f) => f.flags.length >= 2);
    out.push(row('frames with 2+ flags', bad.length, '0', bad.length === 0, bad.map((f) => `frame ${f.frame}: ${f.flags.join('; ')}`)));
    const voids = frames.filter((f) => isVoidFrame(f, width));
    out.push(row('void frames (>70% empty, no focal)', voids.length, '0', voids.length === 0, voids.map((f) => `frame ${f.frame}: ${Math.round(f.empty * 100)}% empty, focal ${Math.round(f.focalShare * 100)}%`)));
  }
  if (images) {
    out.push(
      row(`image file width >= shown x ${DPR}`, images.low.length, '0', images.low.length === 0, images.low),
      row('pasted boxes', images.pasted.length, '0', images.pasted.length === 0, images.pasted),
      row('repeated images', images.repeated.length, '0', images.repeated.length === 0, images.repeated),
      row('broken images (naturalWidth 0)', (images.broken ?? []).length, '0', !(images.broken ?? []).length, images.broken ?? []),
      row('alt text painted as page text', (images.altShown ?? []).length, '0', !(images.altShown ?? []).length, images.altShown ?? []),
      images.lcp
        ? row('LCP image', `${images.lcp.lazy ? 'lazy' : 'eager'}, ${images.lcp.visibleT0 ? 'visible' : 'hidden'} at t0`, 'not lazy, visible at t0', !images.lcp.lazy && images.lcp.visibleT0, [images.lcp.img])
        : row('LCP image', 'not an image', 'n/a', true),
    );
  }
  out.push(...(look ? productRows(product, width, look) : deck ? [] : layoutHeroRows(layout, width)), ...canvasRows(canvas), ...overlapRows(textOver), ...paletteRows(palette), ...brandRows(fonts, brand, palette));
  return out;
};
