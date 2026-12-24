// Runs in the page: the DOM text that sits over what a canvas paints. Each visible canvas (32 px or more) is read where a text box covers it:
// a pixel that differs from the canvas's own background (its most common color) and is not transparent is painted, and a box with 2 % or more
// of painted pixels overlaps. A canvas with no 2d context (WebGL, bitmaprenderer) or one `getImageData` refuses (tainted) is `unread`: its
// text boxes are listed with the reason, never counted as 0 overlaps.
() => {
  const vw = innerWidth; const vh = innerHeight;
  const hidden = (el) => { let alpha = 1; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return true; alpha *= parseFloat(cs.opacity); } return alpha < 0.05; };
  const clip = (r) => ({ l: Math.max(0, r.left), t: Math.max(0, r.top), r: Math.min(vw, r.right), b: Math.min(vh, r.bottom) });
  const canvases = [...document.querySelectorAll('canvas')].flatMap((el) => {
    const r = clip(el.getBoundingClientRect());
    return r.r - r.l >= 32 && r.b - r.t >= 32 && !hidden(el)
      ? [{ el, box: r, label: `canvas${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}` }]
      : [];
  });
  const out = { canvases: canvases.length, overlaps: [], unread: [] };
  if (!canvases.length) return out;
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !el || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName) || el.closest('canvas') || hidden(el)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const box = clip(range.getBoundingClientRect());
    if (box.r > box.l && box.b > box.t) texts.push({ text: n.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), box });
  }
  const key = (d, i) => `${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3] > 16 ? d[i + 3] >> 5 : 0}`;
  for (const { el, box, label } of canvases) {
    const rect = el.getBoundingClientRect();
    const sx = el.width / rect.width; const sy = el.height / rect.height;
    const ctx = el.getContext('2d');
    let background = null;
    for (const t of texts) {
      const l = Math.max(box.l, t.box.l); const tp = Math.max(box.t, t.box.t); const r = Math.min(box.r, t.box.r); const b = Math.min(box.b, t.box.b);
      if (r <= l || b <= tp) continue;
      if (!ctx) { out.unread.push({ text: t.text, canvas: label, reason: 'no 2d context (WebGL or another context): its pixels cannot be read' }); continue; }
      try {
        if (!background) {
          const all = ctx.getImageData(0, 0, el.width, el.height).data;
          const counts = new Map();
          const step = Math.max(1, Math.floor(all.length / 4 / 40000)) * 4;
          for (let i = 0; i < all.length; i += step) counts.set(key(all, i), (counts.get(key(all, i)) ?? 0) + 1);
          background = [...counts].sort((x, y) => y[1] - x[1])[0][0];
        }
        const w = Math.max(1, Math.round((r - l) * sx)); const h = Math.max(1, Math.round((b - tp) * sy));
        const d = ctx.getImageData(Math.round((l - rect.left) * sx), Math.round((tp - rect.top) * sy), w, h).data;
        let painted = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 16 && key(d, i) !== background) painted++;
        if (painted / (d.length / 4) >= 0.02) out.overlaps.push({ text: t.text, canvas: label });
      } catch (e) { out.unread.push({ text: t.text, canvas: label, reason: `${e.name}: its pixels cannot be read` }); }
    }
  }
  return out;
}
