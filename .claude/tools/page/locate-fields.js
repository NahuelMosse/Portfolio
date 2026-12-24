// Runs in the page: where each label is, whether it is seen on load, how its value weighs against it and its tone; and where
// each signal state of the card is shown, and in which tone.
({ labels, words = [] }) => {
  const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().replace(/[:：]\s*$/, '').toLowerCase();
  const els = [...document.body.querySelectorAll('*')].filter((e) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(e.tagName));
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true); };
  // Any computed color (rgb, oklab or color() from a color-mix) as sRGB 0-255 and alpha, read off one painted pixel.
  const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const painted = new Map();
  const rgba = (c) => {
    if (!painted.has(c)) {
      ink.clearRect(0, 0, 1, 1); ink.fillStyle = '#000'; ink.fillStyle = c; ink.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
      painted.set(c, [r, g, b, a / 255]);
    }
    return painted.get(c);
  };
  const lum =([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const behind = (e) => { for (let p = e; p; p = p.parentElement) { const c = rgba(getComputedStyle(p).backgroundColor); if (c[3] > 0.5) return c; } return [255, 255, 255, 1]; };
  const contrast = (e) => { const a = lum(rgba(getComputedStyle(e).color)); const b = lum(behind(e)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  const style = (e) => { const s = getComputedStyle(e); return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight) || 400, contrast: contrast(e) }; };
  const leaf = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  // A value is cut when it, or the box that holds it, clips text wider than itself (an ellipsis, or overflow hidden).
  const cut = (v) => [v, v.parentElement].some((e) => e && e.clientWidth > 0 && getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1);
  // The tone an element is shown in: red (danger) or amber (warning) in its text, its background, a border or an icon beside it.
  const tones = (e) => {
    const hue = (c, bg) => {
      const [r, g, b, a] = rgba(c).map((v, i) => (i < 3 ? v / 255 : v));
      if (a < 0.1) return null;
      const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
      const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
      if (s < 0.3 || l < 0.12 || l > (bg ? 0.985 : 0.85)) return null;
      const h = (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
      const deg = (h + 360) % 360;
      return deg >= 330 || deg < 18 ? 'danger' : deg < 65 ? 'warning' : null;
    };
    const h0 = e.getBoundingClientRect().height;
    const chain = [];
    for (let a = e, up = 0; a && a !== document.body && up < 4; a = a.parentElement, up++) { if (up && a.getBoundingClientRect().height > Math.max(3 * h0, h0 + 48)) break; chain.push(a); }
    const icons = [...(e.parentElement?.children ?? [])].filter((x) => x !== e && (!x.textContent.trim() || /^[^\p{L}\p{N}]{1,2}$/u.test(x.textContent.trim())));
    const out = new Set();
    // The element, the boxes around it, an icon beside it, an svg inside, and the mark a ::before or ::after draws (a dot, a bar).
    for (const x of [...chain, ...icons, ...e.querySelectorAll('svg')]) {
      const marks = [null, '::before', '::after'].map((p) => getComputedStyle(x, p)).filter((s, i) => !i || (s.content !== 'none' && s.display !== 'none'));
      for (const s of marks) {
        const found = [hue(s.color), hue(s.backgroundColor, true), x instanceof SVGElement ? hue(s.fill) : null,
          ...['Top', 'Right', 'Bottom', 'Left'].map((side) => (parseFloat(s[`border${side}Width`]) > 0 ? hue(s[`border${side}Color`]) : null))];
        for (const t of found) if (t) out.add(t);
      }
    }
    return [...out];
  };
  const valueOf = (l) => {
    if (l.matches('th,[role=columnheader],[role=rowheader]') || l.closest('th,[role=columnheader]')) return null;
    const lr = l.getBoundingClientRect();
    for (let a = l.parentElement, up = 0; a && a !== document.body && up < 3; a = a.parentElement, up++) {
      const cands = [...a.querySelectorAll('*')].filter((e) => e !== l && !l.contains(e) && !e.contains(l) && leaf(e) && seen(e));
      if (!cands.length) continue;
      const dist = (e) => { const r = e.getBoundingClientRect(); return Math.hypot(Math.max(0, r.left - lr.right, lr.left - r.right), Math.max(0, r.top - lr.bottom, lr.top - r.bottom)); };
      const v = cands.sort((x, y) => dist(x) - dist(y))[0];
      const r = v.getBoundingClientRect();
      return { text: v.textContent.trim().slice(0, 40), ...style(v), cut: cut(v), tones: tones(v), first: r.top < innerHeight && r.bottom > 0 };
    }
    return null;
  };
  const inView = (r) => r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0;
  const fields = labels.map((label) => {
    const want = norm(label);
    const hits = els.filter((e) => norm(e.textContent) === want || norm(e.getAttribute('aria-label')) === want)
      .filter((e, _, all) => !all.some((o) => o !== e && e.contains(o) && norm(o.textContent) === want));
    if (!hits.length) return { label, found: false };
    const shown = hits.filter(seen);
    const e = shown[0] ?? hits[0];
    const r = e.getBoundingClientRect();
    const visible = shown.length > 0;
    const first = visible && inView(r);
    return { label, found: true, visible, first, top: Math.round(r.top + scrollY), box: { left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY }, own: visible ? style(e) : null, value: visible ? valueOf(e) : null };
  });
  // Each visible element whose whole text is a signal state (marks around it aside), outside controls, options and headers.
  const bare = (t) => norm(t).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const wanted = new Map(words.map((w) => [bare(w), w]));
  const signals = [];
  for (const e of els) {
    const word = wanted.get(bare(e.textContent));
    if (!word || !seen(e) || e.closest('button,select,option,label,th,input,textarea,[role=tab],[role=option],[role=columnheader],[aria-hidden=true]')) continue;
    if ([...e.children].some((c) => bare(c.textContent) === bare(word))) continue;
    const r = e.getBoundingClientRect();
    signals.push({ word, tones: tones(e), top: Math.round(r.top + scrollY), first: inView(r) });
  }
  return { fields, signals };
}
