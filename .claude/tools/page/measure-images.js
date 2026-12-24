// Runs in the page, at DPR 2: file width against rendered width, pasted boxes, repeated sources, the LCP image.
async ({ margin, dpr }) => {
  const label = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''} ${(el.getAttribute('alt') || (el.currentSrc || '').split('/').pop() || '').slice(0, 24)}`;
  const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const imgs = [...document.querySelectorAll('img')].filter((i) => shown(i) && i.currentSrc && !/\.svg(\?|$)/i.test(i.currentSrc) && !i.currentSrc.startsWith('data:image/svg'));
  const fileWidth = async (src) => {
    const p = new Image(); p.src = src;
    try { await p.decode(); } catch { return null; }
    return p.naturalWidth;
  };
  // A broken image (finished loading with no pixels) paints its alt as text or an empty box; a lazy one still waiting is not complete.
  const broken = [...document.querySelectorAll('img')].filter((i) => {
    const cs = getComputedStyle(i);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && (i.hasAttribute('src') || i.hasAttribute('srcset')) && i.complete && i.naturalWidth === 0;
  });
  const brokenLabels = broken.map(label);
  const altShown = broken.filter((i) => (i.getAttribute('alt') || '').trim()).map((i) => `${label(i)}: "${i.getAttribute('alt').trim().slice(0, 40)}" is painted as page text`);
  const low = []; const sizes = [];
  for (const i of imgs) {
    const w = i.getBoundingClientRect().width;
    if (w < 64) continue;
    const nat = await fileWidth(i.currentSrc);
    if (nat != null && nat < Math.round(w * dpr) - 1) low.push(`${label(i)}: file ${nat} px, shown ${Math.round(w)} px (needs ${Math.round(w * dpr)})`);
    sizes.push({ img: label(i), file: nat, shown: Math.round(w) });
  }

  const textRects = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim() || !n.parentElement.getClientRects().length || ['SCRIPT', 'STYLE'].includes(n.parentElement.tagName)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) if (r.width > 1) textRects.push(r);
  }
  const bgOf = (el) => {
    for (let e = el.parentElement; e; e = e.parentElement) {
      const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || parseFloat(m[3]) > 0.5)) return { el: e, rgb: m.slice(0, 3).map(Number) };
    }
    return { el: document.documentElement, rgb: [255, 255, 255] };
  };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const meanColor = (img) => {
    try {
      const c = document.createElement('canvas'); c.width = 8; c.height = 8;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, 8, 8);
      const d = x.getImageData(0, 0, 8, 8).data; const s = [0, 0, 0];
      for (let k = 0; k < d.length; k += 4) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2]; }
      return s.map((v) => v / 64);
    } catch { return null; }
  };
  const pasted = []; const unknown = [];
  for (const i of imgs) {
    const r = i.getBoundingClientRect();
    if (r.width < 120 || r.height < 80) continue;
    const { el: box, rgb } = bgOf(i);
    const b = box === document.documentElement ? { left: 0, right: innerWidth, top: -scrollY, bottom: document.documentElement.scrollHeight - scrollY } : box.getBoundingClientRect();
    const m = [r.left - b.left, b.right - r.right, r.top - b.top, b.bottom - r.bottom];
    if (m.some((v) => v < margin)) continue;
    if (textRects.some((t) => Math.min(t.right, r.right) > Math.max(t.left, r.left) && Math.min(t.bottom, r.bottom) > Math.max(t.top, r.top))) continue;
    const mean = meanColor(i);
    if (!mean) { unknown.push(label(i)); continue; }
    const [hi, lo] = [Math.max(lum(mean), lum(rgb)), Math.min(lum(mean), lum(rgb))];
    if ((hi + 0.05) / (lo + 0.05) >= 1.3) pasted.push(`${label(i)}: ${m.map(Math.round).join('/')} px of margin over a contrasting background`);
  }

  const seen = new Map();
  for (const i of imgs) {
    if (i.getBoundingClientRect().width < 64) continue;
    const s = i.currentSrc;
    const key = s.startsWith('data:') ? `data:${s.length}:${s.slice(-48)}` : s.split('?')[0].split('/').pop().replace(/-\d+(\.\w+)$/, '$1');
    seen.set(key, [...(seen.get(key) ?? []), label(i)]);
  }
  const repeated = [...seen.values()].filter((v) => v.length > 1).map((v) => `${v[0]} x${v.length}`);

  // Without an LCP entry (a canvas or a video is never one) the largest image is only a candidate if it was painted at t0.
  const top = [...imgs].filter((i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && (!window.__t0 || window.__t0.includes(label(i))); }).sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
  const entries = window.__lcp ?? [];
  const lastEl = entries.length ? entries[entries.length - 1].element : null;
  const lcpEl = lastEl && lastEl.isConnected ? lastEl : null;
  const cand = lcpEl && lcpEl.tagName === 'IMG' ? lcpEl : (!lcpEl ? top : null);
  let lcp = null;
  if (cand) lcp = { img: label(cand), lazy: cand.loading === 'lazy', visibleT0: window.__t0 ? window.__t0.includes(label(cand)) : true };
  return { low, pasted, unknown, repeated, lcp, sizes, broken: brokenLabels, altShown };
}
