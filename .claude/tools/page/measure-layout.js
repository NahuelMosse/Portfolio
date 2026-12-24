// Runs in the page, at the top of the document: the hero span (the horizontal extent of the content blocks of the first viewport, chrome left out)
// and, per top-level section, `cols`: the most blocks side by side in one row. Desktop is judged against the phone with these (`crossWidthRows`).
() => {
  const vw = innerWidth; const vh = innerHeight;
  const vis = (cs) => cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05;
  const CHROME = '[id*=cookie i], [class*=cookie i], [id*=consent i], [class*=consent i], [id*=gdpr i], [class*=gdpr i], [id*=onetrust], [class*=onetrust], [class*=cc-window], [class*=cmp-], [id*=cmp-]';
  const isChrome = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.matches(CHROME) || e.tagName === 'NAV' || e.tagName === 'FOOTER' || e.getAttribute('role') === 'navigation') return true;
      if (e.tagName === 'HEADER' && e.getBoundingClientRect().height < 0.3 * vh) return true;
      const pos = getComputedStyle(e).position;
      if ((pos === 'fixed' || pos === 'sticky') && e.getBoundingClientRect().width * e.getBoundingClientRect().height < 0.15 * vw * vh) return true;
    }
    return false;
  };
  const blocksIn = (root) => {
    const by = new Map();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (n.textContent.trim().length < 2 || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !vis(getComputedStyle(el)) || isChrome(el)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const key = el.closest('p,h1,h2,h3,h4,h5,h6,li,a,button,label,figcaption,dt,dd,td,th') || el;
      for (const r of rg.getClientRects()) if (r.width > 2 && r.height > 4) by.set(key, [...(by.get(key) ?? []), r]);
    }
    const out = [];
    for (const rs of by.values()) out.push({ l: Math.min(...rs.map((r) => r.left)), t: Math.min(...rs.map((r) => r.top)), r: Math.max(...rs.map((r) => r.right)), b: Math.max(...rs.map((r) => r.bottom)) });
    for (const el of root.querySelectorAll('img, video, canvas, svg')) {
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 4000 || (el.tagName === 'svg' && r.width < 60) || !vis(getComputedStyle(el)) || isChrome(el)) continue;
      out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
    return out;
  };
  const colsOf = (blocks) => {
    const rows = [];
    for (const b of [...blocks].sort((x, y) => x.t - y.t)) {
      const row = rows.find((q) => Math.min(q.b, b.b) - Math.max(q.t, b.t) >= 0.5 * Math.min(q.b - q.t, b.b - b.t));
      if (row) { row.items.push(b); row.t = Math.min(row.t, b.t); row.b = Math.max(row.b, b.b); } else rows.push({ t: b.t, b: b.b, items: [b] });
    }
    let max = 0;
    for (const row of rows) {
      let cols = 0; let edge = -Infinity;
      for (const b of row.items.sort((x, y) => x.l - y.l)) if (b.l >= edge - 2) { cols++; edge = b.r; } else edge = Math.max(edge, b.r);
      max = Math.max(max, cols);
    }
    return max;
  };
  const first = blocksIn(document.body).map((b) => ({ l: Math.max(0, b.l), r: Math.min(vw, b.r), t: Math.max(0, b.t), b: Math.min(vh, b.b) })).filter((b) => b.b > b.t && b.r > b.l);
  const hero = first.length ? { n: first.length, span: +((Math.max(...first.map((b) => b.r)) - Math.min(...first.map((b) => b.l))) / vw).toFixed(3), widest: +(Math.max(...first.map((b) => b.r - b.l)) / vw).toFixed(3) } : { n: 0, span: 0, widest: 0 };
  const all = [...document.querySelectorAll('section, [data-section]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height >= 120 && vis(getComputedStyle(e)); });
  const top = all.filter((s) => !all.some((o) => o !== s && o.contains(s)));
  const sections = top.map((s, i) => ({ name: s.id ? `#${s.id}` : s.getAttribute('data-section') || `section ${i + 1}`, cols: colsOf(blocksIn(s)) }));
  return { hero, sections };
}
