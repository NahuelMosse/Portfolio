// Runs in the page: the composition of the current viewport frame. Chrome is not counted: nav, header and footer bars, cookie and consent
// layers and fixed or sticky layers under 15 % of the viewport. A fixed or pinned layer of 15 % or more (scene, canvas, pinned section) is content.
// Elements are text blocks and media of 4000 px² or more; the focal one is the biggest; the empty share is over a 24 px grid.
() => {
  const vw = innerWidth; const vh = innerHeight;
  const vis = (cs) => cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05;
  const CHROME = '[id*=cookie i], [class*=cookie i], [id*=consent i], [class*=consent i], [id*=gdpr i], [class*=gdpr i], [id*=onetrust], [class*=onetrust], [class*=cc-window], [class*=cmp-], [id*=cmp-], [aria-label*=cookie i], [aria-label*=consent i]';
  const area = (e) => { const r = e.getBoundingClientRect(); return Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top)); };
  const isChrome = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.matches(CHROME) || ['NAV'].includes(e.tagName) || e.getAttribute('role') === 'navigation') return true;
      if (['HEADER', 'FOOTER'].includes(e.tagName) && !e.parentElement.closest('article, section, main') ) return true;
      const pos = getComputedStyle(e).position;
      if ((pos === 'fixed' || pos === 'sticky') && area(e) < 0.15 * vw * vh) return true;
    }
    return false;
  };
  const clip = (r) => { const l = Math.max(0, r.left); const t = Math.max(0, r.top); const rr = Math.min(vw, r.right); const b = Math.min(vh, r.bottom); return rr > l && b > t ? { l, t, r: rr, b, w: rr - l, h: b - t } : null; };
  const textBy = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.textContent.trim().length < 2) continue;
    const el = n.parentElement;
    if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !vis(getComputedStyle(el)) || isChrome(el)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rs = [...rg.getClientRects()].map(clip).filter((r) => r && r.w > 2 && r.h > 4);
    if (!rs.length) continue;
    const key = el.closest('p,h1,h2,h3,h4,h5,h6,li,a,button,label,figcaption,dt,dd,td,th') || el;
    const o = textBy.get(key) || { rs: [], fs: 0 };
    o.rs.push(...rs); o.fs = Math.max(o.fs, parseFloat(getComputedStyle(el).fontSize)); textBy.set(key, o);
  }
  const all = [];
  for (const o of textBy.values()) {
    const l = Math.min(...o.rs.map((r) => r.l)); const t = Math.min(...o.rs.map((r) => r.t)); const r = Math.max(...o.rs.map((q) => q.r)); const b = Math.max(...o.rs.map((q) => q.b));
    all.push({ k: 'text', l, t, r, b, fs: o.fs });
  }
  const media = [];
  for (const el of document.querySelectorAll('img, video, canvas, svg, *')) {
    const cs = getComputedStyle(el);
    if (!vis(cs) || !(['IMG', 'VIDEO', 'CANVAS'].includes(el.tagName) || (el.tagName === 'svg' && el.getBoundingClientRect().width > 60) || /url\(/.test(cs.backgroundImage))) continue;
    const c = clip(el.getBoundingClientRect());
    if (!c || c.w * c.h < 4000 || isChrome(el)) continue;
    if (media.some((m) => Math.abs(m.l - c.l) < 4 && Math.abs(m.t - c.t) < 4 && Math.abs(m.r - c.r) < 4 && Math.abs(m.b - c.b) < 4)) continue;
    media.push({ k: 'media', ...c });
  }
  all.push(...media);
  const fa = vw * vh;
  for (const i of all) { i.w = i.r - i.l; i.h = i.b - i.t; i.a = i.w * i.h; }
  if (!all.length) return { n: 0, focalShare: 0, focalKind: 'none', competing: 0, axes: 0, empty: 1 };
  const G = 24; const gw = Math.ceil(vw / G); const gh = Math.ceil(vh / G); const cov = new Uint8Array(gw * gh);
  for (const i of all) {
    if (i.k === 'media' && i.a > 0.9 * fa) continue;
    for (let y = Math.floor(i.t / G); y < Math.ceil(i.b / G); y++) for (let x = Math.floor(i.l / G); x < Math.ceil(i.r / G); x++) if (x >= 0 && y >= 0 && x < gw && y < gh) cov[y * gw + x] = 1;
  }
  let empty = 0; for (const c of cov) if (!c) empty++;
  // A box over 90 % of the viewport is the backdrop (a scene, a pinned full-bleed image), not the focus; it leads only when it is all there is.
  const front = all.filter((i) => i.a <= 0.9 * fa);
  const sorted = [...(front.length ? front : all)].sort((a, b) => b.a - a.a);
  const f = sorted[0];
  const texts = all.filter((i) => i.k === 'text');
  const maxFs = Math.max(0, ...texts.map((t) => t.fs));
  const competing = (front.length ? front : all).filter((i) => i !== f && i.a >= 0.5 * f.a).length + (maxFs ? texts.filter((t) => t.fs >= 0.7 * maxFs && t !== f).length : 0);
  const centered = all.filter((i) => Math.abs((i.l + i.r) / 2 - vw / 2) < 10 && i.w < vw * 0.9);
  const edges = [];
  for (const l of all.filter((i) => !centered.includes(i) && !(i.k === 'media' && i.l <= 2)).map((i) => i.l).sort((a, b) => a - b)) if (!edges.length || l - edges[edges.length - 1] > 8) edges.push(l);
  return { n: all.length, focalShare: +(f.a / fa).toFixed(3), focalKind: f.k, competing, axes: edges.length + (centered.length ? 1 : 0), empty: +(empty / (gw * gh)).toFixed(3) };
}
