// The screens a page is checked at, one list for every tool: small and common phones, one of them lying down, tablet both ways, the browser window of the
// usual laptops and monitors (the screen less the browser's bars), a 27-inch and an ultrawide. The round captures a few widths in
// full and measures all of these: sideways scroll, links something covers, and sections taller than the screen on a desktop.
import { sectionOf } from './card-doc.mjs';
import { pageFn } from './page-fn.mjs';

export const SCREENS = ['360x640', '360x740', '390x844', '844x390', '768x1024', '1024x768', '1366x650', '1536x730', '1440x900', '1920x950', '2560x1300', '3440x1300'];
// The common monitor, whose sections are captured one by one.
export const MONITOR = '1920x950';
// A phone, upright or lying down.
export const isPhone = (width, height) => width < 700 || height < 500;
export const TALL_FROM_WIDTH = 1024;
export const SECTION_SCREENS_MAX = 1.15;

export const measureScreenFit = pageFn('screen-fit');

// The `tall-ok: <section> · <why>` lines of the `## Gate` of a card.md text, as { name, why }. The why is required.
export const tallOk = (cardText) => (sectionOf(cardText, 'Gate') ?? '').split('\n').flatMap((line) => {
  const m = line.match(/^\s*(?:[-*]\s*)?tall-ok:\s*(.+?)\s*·\s*(\S.*?)\s*$/);
  return m ? [{ name: m[1].replace(/^`|`$/g, ''), why: m[2] }] : [];
});

const screensOf = (height, window) => Math.round((height / window) * 100) / 100;

// Pure: the rows of the screen set. `sizes` is one { key, overflow, wide, sections, covered } per screen, or { key, error } when it was not measured.
// The height of a section is a landing's rule: a product screen scrolls its lists.
export const screenRows = (sizes, { product = false, declared = [] } = {}) => {
  const unread = sizes.filter((s) => s.error).map((s) => `not measured at ${s.key}: ${s.error}`);
  const read = sizes.filter((s) => !s.error);
  const row = (rule, value, range, bad, detail) => ({ rule, value, range, pass: !bad && !unread.length, ...(!bad && unread.length ? { couldNot: true } : {}), detail: [...detail, ...unread] });
  const wide = read.filter((s) => s.overflow > 1);
  const rows = [row('screens: no sideways scroll', `${wide.length} of ${sizes.length}`, '0 screens scroll sideways', wide.length, wide.map((s) => `${s.key}: ${s.overflow} px past the edge${s.wide.length ? ` (${s.wide.join(', ')})` : ''}`))];
  const under = read.filter((s) => s.covered?.length);
  rows.push(row('screens: no link is covered', `${under.length} of ${sizes.length}`, '0 screens with a link or button something lies over', under.length, under.map((s) => `${s.key}: ${s.covered.join(', ')}`)));
  if (product) return rows;
  const tall = new Map(); const accepted = new Map();
  for (const s of read) {
    const [w, h] = s.key.split('x').map(Number);
    if (w < TALL_FROM_WIDTH) continue;
    for (const x of s.sections) {
      const n = screensOf(x.height, h);
      if (x.pinned || n <= SECTION_SCREENS_MAX) continue;
      const ok = declared.find((d) => x.name.includes(d.name));
      if (ok) accepted.set(x.name, ok.why);
      else tall.set(x.name, [...(tall.get(x.name) ?? []), `${n.toFixed(2)} at ${s.key}`]);
    }
  }
  rows.push(row('screens: sections fit the screen', `${tall.size} taller`, `a section is ${SECTION_SCREENS_MAX} screens tall or less from ${TALL_FROM_WIDTH} px wide, or a \`tall-ok: <section> · <why>\` line in ## Gate`, tall.size,
    [...[...tall].map(([name, at]) => `${name}: ${at.join(', ')} (screens tall)`), ...[...accepted].map(([name, why]) => `accepted ${name}: ${why}`)]));
  return rows;
};
