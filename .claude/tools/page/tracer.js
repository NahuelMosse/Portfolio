// Runs in the page. Installed with addInitScript, so it also records the load. It follows either the
// elements around the viewport (`root` null) or one element and its descendants, one sample per frame.
() => {
  if (window.__mt || window !== window.top) return;
  const COLS = ['left', 'top', 'width', 'height', 'opacity', 'tx', 'ty', 'sx', 'sy', 'rot'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'HEAD', 'TITLE', 'BR', 'TEMPLATE']);
  const ids = new WeakMap();
  const meta = new Map();
  const sent = new Set();
  let next = 1;
  const idOf = (n) => { let i = ids.get(n); if (!i) { i = next++; ids.set(n, i); } return i; };
  const known = (n) => {
    const id = idOf(n);
    if (!meta.has(id)) {
      let fixed = false;
      for (let e = n; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') { fixed = true; break; }
      const cls = [...n.classList].slice(0, 2).map((c) => `.${c}`).join('');
      const own = [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join(' ').trim().replace(/\s+/g, ' ').slice(0, 24);
      meta.set(id, {
        label: `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${cls}${own ? ` “${own}”` : ''}`,
        parent: n.parentElement ? idOf(n.parentElement) : 0,
        tag: n.tagName.toLowerCase(),
        h1: { is: n.tagName === 'H1', inside: !!n.parentElement?.closest('h1'), contains: !!n.querySelector('h1') },
        inFirst: n.getBoundingClientRect().top + scrollY < innerHeight,
        fixed,
      });
    }
    return id;
  };
  const pose = (n, viewport) => {
    const r = n.getBoundingClientRect();
    const cs = getComputedStyle(n);
    let tx = 0, ty = 0, sx = 1, sy = 1, rot = 0;
    if (cs.transform !== 'none') {
      try {
        const m = new DOMMatrixReadOnly(cs.transform);
        tx = m.m41; ty = m.m42; sx = Math.hypot(m.a, m.b); sy = Math.hypot(m.c, m.d); rot = (Math.atan2(m.b, m.a) * 180) / Math.PI;
      } catch {}
    }
    if (cs.translate && cs.translate !== 'none') { const p = cs.translate.split(' ').map(parseFloat); tx += p[0] || 0; ty += p[1] || 0; }
    if (cs.scale && cs.scale !== 'none') { const p = cs.scale.split(' ').map(parseFloat); sx *= p[0]; sy *= p[1] ?? p[0]; }
    if (cs.rotate && cs.rotate !== 'none') rot += parseFloat(cs.rotate) || 0;
    const ox = viewport ? 0 : scrollX;
    const oy = viewport ? 0 : scrollY;
    return [r.left + ox, r.top + oy, r.width, r.height, parseFloat(cs.opacity), tx, ty, sx, sy, rot];
  };
  const pick = (root) => {
    if (root) return [root, ...root.querySelectorAll('*')].filter((n) => !SKIP.has(n.tagName)).slice(0, 60);
    const out = [];
    if (!document.body) return out;
    for (const n of document.body.querySelectorAll('*')) {
      if (out.length >= 500) break;
      if (SKIP.has(n.tagName) || n.ownerSVGElement) continue;
      const r = n.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < -innerHeight || r.top > 2 * innerHeight) continue;
      out.push(n);
    }
    return out;
  };
  const recs = new Map();
  let running = false;
  const frame = (ts) => {
    for (const rec of recs.values()) {
      if (!rec.active) continue;
      if (rec.frame % rec.every === 0) rec.list = pick(rec.root);
      for (const n of rec.list) {
        const id = known(n);
        let e = rec.elems.get(id);
        if (!e) { e = { id, t: [] }; for (const c of COLS) e[c] = []; rec.elems.set(id, e); }
        const p = pose(n, meta.get(id).fixed);
        e.t.push(ts);
        COLS.forEach((c, i) => e[c].push(p[i]));
      }
      rec.frame++;
      if (rec.stopAt && ts >= rec.stopAt) rec.active = false;
    }
    if ([...recs.values()].some((r) => r.active)) requestAnimationFrame(frame); else running = false;
  };
  document.addEventListener('click', (e) => { for (const r of recs.values()) if (r.active) r.marks.push(e.timeStamp); }, true);
  window.__mt = {
    begin(name, o = {}) {
      recs.set(name, { active: true, root: o.root ?? null, rootId: o.root ? idOf(o.root) : 0, every: o.every ?? 5, frame: 0, list: [], elems: new Map(), marks: [], t0: performance.now(), stopAt: o.at ?? (o.ms ? performance.now() + o.ms : 0) });
      if (o.root) known(o.root);
      if (!running) { running = true; requestAnimationFrame(frame); }
    },
    active: (name) => !!recs.get(name)?.active,
    end(name) {
      const rec = recs.get(name);
      if (!rec) return null;
      rec.active = false;
      recs.delete(name);
      const r = (x) => Math.round(x * 100) / 100;
      return {
        t0: rec.t0, marks: rec.marks,
        elems: [...rec.elems.values()].map((e) => {
          const m = meta.get(e.id);
          const out = { ...m, id: e.id, root: e.id === rec.rootId, t: e.t.map(r) };
          for (const c of COLS) out[c] = e[c].map(r);
          return out;
        }),
      };
    },
    snapshot() {
      const rows = [];
      const fresh = [];
      for (const n of pick(null)) {
        const id = known(n);
        if (!sent.has(id)) { sent.add(id); fresh.push([id, meta.get(id)]); }
        rows.push([id, ...pose(n, true)]);
      }
      return { y: scrollY, rows, fresh };
    },
  };
  window.__mt.begin('load', { every: 2, at: 4000 });
}
