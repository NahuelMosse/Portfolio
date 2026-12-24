// Runs in the page: computed fills and text colors, normalized to rgb. A background image makes a surface unknown (null), never guessed.
() => {
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (v) => {
    const m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\s*\)$/);
    if (m) { const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]); return [+m[1], +m[2], +m[3], a]; }
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = v; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05; };
  const surface = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (!/^none(\s*,\s*none)*$/.test(cs.backgroundImage)) return null;
      const c = rgba(cs.backgroundColor);
      if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let base = [255, 255, 255];
    for (const l of layers.reverse()) base = over(l, base);
    return base;
  };
  const label = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''} "${(el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 20)}"`;
  const CTL = 'a, button, [role=button], input[type=submit], .btn, .cta, [data-cta]';
  const fillOf = (el) => {
    const cs = getComputedStyle(el);
    if (!/^none(\s*,\s*none)*$/.test(cs.backgroundImage)) return null;
    const c = rgba(cs.backgroundColor);
    if (c[3] < 0.5) return null;
    const under = el.parentElement ? surface(el.parentElement) : [255, 255, 255];
    return under ? over(c, under) : c.slice(0, 3);
  };
  // The paint of a control under a gradient: its first stop that covers (alpha 0.5 or more), in any color syntax; with only
  // translucent stops (a glare, a fade from transparent), the background color under them.
  const STOP = /(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^()]*(?:\([^()]*\)[^()]*)*\)|#[0-9a-f]{3,8}\b/gi;
  const paintOf = (el, cs) => {
    if (/^none(\s*,\s*none)*$/.test(cs.backgroundImage)) return null;
    const opaque = (cs.backgroundImage.match(STOP) ?? []).map(rgba).find((c) => c[3] >= 0.5);
    if (opaque) return opaque.slice(0, 3);
    const c = rgba(cs.backgroundColor);
    if (c[3] < 0.5) return null;
    const under = el.parentElement ? surface(el.parentElement) : [255, 255, 255];
    return under ? over(c, under) : c.slice(0, 3);
  };
  const controls = [...document.querySelectorAll(CTL)].filter(shown).map((el) => {
    const cs = getComputedStyle(el);
    const bw = parseFloat(cs.borderTopWidth);
    return { el, label: label(el), fill: fillOf(el), paint: paintOf(el, cs), under: el.parentElement ? surface(el.parentElement) : null, color: rgba(cs.color).slice(0, 3), border: bw > 0 && cs.borderTopStyle !== 'none' ? rgba(cs.borderTopColor).slice(0, 3) : null };
  });
  const pickPrimary = (list) => {
    const marked = list.find((c) => c.el.matches('[data-cta], [data-primary], .cta, .btn-primary') && c.fill);
    if (marked) return marked;
    const filled = list.filter((c) => c.fill);
    return filled.find((c) => Math.max(...c.fill) - Math.min(...c.fill) > 30) || filled[0] || null;
  };
  const tagged = document.querySelector('[data-kit-cta]');
  const primary = controls.find((c) => c.el === tagged && c.fill) || pickPrimary(controls);
  const variants = [];
  for (const attr of ['data-flavor', 'data-variant']) {
    const seen = new Set();
    for (const root of document.querySelectorAll(`[${attr}]`)) {
      const name = root.getAttribute(attr);
      if (seen.has(name)) continue;
      seen.add(name);
      const p = pickPrimary(controls.filter((c) => root.contains(c.el)));
      if (p) variants.push({ name: `${attr}=${name}`, fill: p.fill });
    }
  }
  const byKey = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim();
    const el = n.parentElement;
    if (t.length < 2 || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !shown(el)) continue;
    const cs = getComputedStyle(el);
    const bg = surface(el);
    if (!bg) continue;
    const fg = over(rgba(cs.color), bg);
    const fs = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 700;
    const large = fs >= 24 || (fs >= 18.66 && bold);
    const key = `${fg.map(Math.round)}|${bg.map(Math.round)}|${large}`;
    const o = byKey.get(key) || { fg, bg, fs, large, chars: 0, ctl: Boolean(el.closest(CTL)), sample: label(el) };
    o.chars += t.length; byKey.set(key, o);
  }
  // The color the brand check reads: the tagged CTA's fill, or the paint of its gradient.
  const taggedCtl = controls.find((c) => c.el === tagged);
  const action = taggedCtl ? (taggedCtl.fill ?? taggedCtl.paint) : primary?.fill ?? null;
  return { primary: primary ? { label: primary.label, fill: primary.fill, under: primary.under } : null, action, controls: controls.map(({ el, ...c }) => ({ ...c, primary: primary ? el === primary.el : false })), variants, texts: [...byKey.values()].slice(0, 300) };
}
