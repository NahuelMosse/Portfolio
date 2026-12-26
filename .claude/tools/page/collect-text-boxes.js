// Runs in the page: every text run in the viewport, one box per text node; a run at opacity 0 (an entrance not played yet) stays with its
// `alpha` so the type scale still reads, and the paint-dependent steps skip it. Left out: copies that cannot be seen (display none, sr-only and clip-path copies, lines clipped away by an `overflow: hidden` ancestor). `g` groups the runs of one
// block (a split heading is one block); `area` is what shows inside the viewport.
() => {
  const vw = innerWidth; const vh = innerHeight;
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (v) => {
    const m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\s*\)$/);
    if (m) { const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]); return [+m[1], +m[2], +m[3], a]; }
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = v; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  };
  const CTL = 'a, button, [role=button], input[type=submit], .btn, .cta, [data-cta]';
  const BLOCK = 'h1,h2,h3,h4,h5,h6,p,li,a,button,label,figcaption,blockquote,dt,dd,td,th';
  const hiddenClip = (cs) => /^rect\(\s*[01](px)?[ ,]+[01](px)?[ ,]+[01](px)?[ ,]+[01](px)?\s*\)/.test(cs.clip) || /^inset\((50|100)%/.test(cs.clipPath);
  // The box of a clip-path shape in viewport px, with its ellipse when it is round; null when it is not read.
  const shapeOf = (e, cs) => {
    const m = cs.clipPath.match(/^(circle|ellipse|inset)\((.*)\)/);
    if (!m || /calc/.test(m[2])) return null;
    const b = e.getBoundingClientRect();
    const px = (v, size) => (v.endsWith('%') ? (parseFloat(v) / 100) * size : parseFloat(v));
    if (m[1] === 'inset') {
      const [t, r = t, u = t, l = r] = m[2].split(' round ')[0].trim().split(/\s+/);
      return { l: b.left + px(l, b.width), t: b.top + px(t, b.height), r: b.right - px(r, b.width), b: b.bottom - px(u, b.height) };
    }
    const [radii, at = '50% 50%'] = m[2].split(/(?:^|\s)at\s/);
    const [ax, ay = '50%'] = at.trim().split(/\s+/);
    const x = px(ax, b.width); const y = px(ay, b.height);
    const [a = '', second = ''] = radii.trim().split(/\s+/);
    const radius = (v, size, sides) => (v === 'farthest-side' ? Math.max(...sides) : !v || v === 'closest-side' ? Math.min(...sides) : px(v, size));
    const round = m[1] === 'circle';
    const rx = radius(a, round ? Math.hypot(b.width, b.height) / Math.SQRT2 : b.width, round ? [x, b.width - x, y, b.height - y] : [x, b.width - x]);
    const ry = round ? rx : radius(second, b.height, [y, b.height - y]);
    const cx = b.left + x; const cy = b.top + y;
    return { l: cx - rx, t: cy - ry, r: cx + rx, b: cy + ry, round: { x: cx, y: cy, rx, ry } };
  };
  const inside = (r, { x, y, rx, ry }) => ((Math.max(r.l, Math.min(x, r.r)) - x) / rx) ** 2 + ((Math.max(r.t, Math.min(y, r.b)) - y) / ry) ** 2 < 1;
  const area = (r) => Math.max(0, r.r - r.l) * Math.max(0, r.b - r.t);
  const groups = new Map();
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim();
    const el = n.parentElement;
    if (!text || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    let alpha = 1; let seen = true; const clips = []; let abs = false; let fixed = false;
    for (let e = el, prev = null; e && e !== document.documentElement; prev = e, e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || hiddenClip(cs)) { seen = false; break; }
      // a closed <details> paints its summary only
      if (e.tagName === 'DETAILS' && !e.open && prev?.tagName !== 'SUMMARY') { seen = false; break; }
      const shape = shapeOf(e, cs);
      if (shape) clips.push(shape);
      alpha *= parseFloat(cs.opacity);
      // an absolute or fixed box leaves the clip of ancestors that are not its containing block
      const clips1 = (cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible') && !fixed && !(abs && e !== el && cs.position === 'static');
      if (e !== el && cs.position !== 'static') abs = false;
      if (cs.position === 'fixed') fixed = true; else if (cs.position === 'absolute') abs = true;
      if (clips1) { const r = e.getBoundingClientRect(); clips.push({ l: r.left, t: r.top, r: r.right, b: r.bottom }); }
    }
    if (!seen) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rs = [];
    for (const q of rg.getClientRects()) {
      let r = { l: Math.max(0, q.left), t: Math.max(0, q.top), r: Math.min(vw, q.right), b: Math.min(vh, q.bottom) };
      for (const c of clips) r = { l: Math.max(r.l, c.l), t: Math.max(r.t, c.t), r: Math.min(r.r, c.r), b: Math.min(r.b, c.b) };
      if (r.r - r.l > 2 && r.b - r.t > 4 && clips.every((c) => !c.round || inside(r, c.round))) rs.push(r);
    }
    if (!rs.length) continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    let g = el.closest(BLOCK) || el;
    for (let up = 0; !el.closest(BLOCK) && up < 3 && g.parentElement && g.parentElement !== document.body && getComputedStyle(g.parentElement).fontSize === cs.fontSize; up++) {
      const pr = g.parentElement.getBoundingClientRect();
      if (pr.width * pr.height > 0.9 * vw * vh) break;
      g = g.parentElement;
    }
    if (!groups.has(g)) groups.set(g, groups.size);
    const label = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''} "${text.replace(/\s+/g, ' ').slice(0, 20)}"`;
    out.push({
      g: groups.get(g), l: Math.min(...rs.map((r) => r.l)), t: Math.min(...rs.map((r) => r.t)), r: Math.max(...rs.map((r) => r.r)), b: Math.max(...rs.map((r) => r.b)),
      area: rs.reduce((s, r) => s + area(r), 0), fs, bold: parseInt(cs.fontWeight, 10) >= 700,
      lh: cs.lineHeight === 'normal' ? 1.2 : parseFloat(cs.lineHeight) / fs, em: cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) / fs,
      color: rgba(cs.color), alpha, chars: text.length, ctl: Boolean(el.closest(CTL)), sample: label,
    });
  }
  const body = getComputedStyle(document.body);
  return { boxes: out, bodyPx: parseFloat(body.fontSize), bodyEm: body.letterSpacing === 'normal' ? 0 : parseFloat(body.letterSpacing) / parseFloat(body.fontSize) };
}
