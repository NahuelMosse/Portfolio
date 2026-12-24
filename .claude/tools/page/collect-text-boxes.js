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
  const area = (r) => Math.max(0, r.r - r.l) * Math.max(0, r.b - r.t);
  const groups = new Map();
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim();
    const el = n.parentElement;
    if (!text || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    let alpha = 1; let seen = true; const clips = []; let abs = false; let fixed = false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || hiddenClip(cs)) { seen = false; break; }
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
      if (r.r - r.l > 2 && r.b - r.t > 4) rs.push(r);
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
