// Runs in the page: what overflows among the text elements of `roots`.
({ selectors }) => {
  const roots = selectors.length ? selectors.flatMap((s) => [...document.querySelectorAll(s)]) : [document.body];
  const seen = new Set();
  const found = [];
  // Every class but the variants (`hover:…`, `w-[3px]`, `w-1/2`): the gate looks for the one that names the element.
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter((c) => c && !/[:[\]/!]/.test(c)).slice(0, 6).map((c) => `.${c}`).join('') : ''}`;
  const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  // A box that does not clip spills whole lines onto what follows it; less than half a line is the ink of
  // a display face set with a line-height under 1, which overlaps nothing.
  const spill = (cs) => (Number.parseFloat(cs.lineHeight) || Number.parseFloat(cs.fontSize) * 1.2) / 2;
  const graphics = [...document.querySelectorAll('svg')].filter((g) => !g.closest('[data-overflow-ok]') && getComputedStyle(g).position !== 'absolute' && getComputedStyle(g).position !== 'fixed' && g.getBoundingClientRect().width > 1);
  const area = (r) => Math.max(0, r.width) * Math.max(0, r.height);
  const common = (a, b) => ({ width: Math.min(a.right, b.right) - Math.max(a.left, b.left), height: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });
  // The first word of `el`'s own text nodes that the layout splits across lines (a box narrower than the word).
  const brokenWord = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType !== 3) continue;
      for (const m of n.textContent.matchAll(/\S{3,}/g)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const rows = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
        if (rows.size > 1) return m[0];
      }
    }
    return null;
  };
  // Text drawn over an SVG that sits in the flow (a gauge, a chart): the two share a box's area.
  const overGraphic = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    return graphics.some((g) => !g.contains(el) && !el.contains(g) && rects.some((r) => { const c = common(r, g.getBoundingClientRect()); return c.width > 0 && c.height > 0 && area(c) > area(r) / 4; }));
  };
  // A small mark (a dot, a badge) cut by the nearest ancestor that clips.
  const clippedMark = (el, box) => {
    if (box.width > 32 || box.height > 32 || box.width <= 1) return null;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (!/hidden|clip/.test(cs.overflowX + cs.overflowY)) continue;
      const clip = a.getBoundingClientRect();
      const c = common(box, clip);
      return c.width > 0 && c.height > 0 && area(c) < area(box) - 1 ? a : null;
    }
    return null;
  };
  for (const root of roots) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (seen.has(el)) continue;
      if (!hasText(el) && !el.closest('[data-overflow-ok]') && !(el instanceof SVGElement)) {
        const cs0 = getComputedStyle(el);
        const clipper = cs0.display !== 'none' && cs0.visibility !== 'hidden' ? clippedMark(el, el.getBoundingClientRect()) : null;
        if (clipper) found.push(`${name(el)} “”: clipped by ${name(clipper)} (a mark of ${Math.round(el.getBoundingClientRect().width)} px is cut)`);
      }
      const cs = getComputedStyle(el);
      const scrollsX = /auto|scroll/.test(cs.overflowX);
      const scrollsY = /auto|scroll/.test(cs.overflowY);
      const clips = /hidden|clip/.test(cs.overflowX) || /hidden|clip/.test(cs.overflowY);
      // A box that clips is measured whichever node holds the text (a span inside a button): its own
      // scroll size includes what its children push out.
      const clipsText = (clips || cs.textOverflow === 'ellipsis') && el.textContent.trim();
      if (!hasText(el) && !clipsText) continue;
      seen.add(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      // Text for screen readers only (a 1 px box that clips) and a clip the code declares (`data-overflow-ok` on the
      // element or an ancestor: a marquee, a masked reveal) are cut on purpose.
      const box = el.getBoundingClientRect();
      if (box.width <= 1 && box.height <= 1 && (clips || cs.clip !== 'auto' || cs.clipPath !== 'none')) continue;
      if (el.closest('[data-overflow-ok]')) continue;
      const ellipsis = cs.textOverflow === 'ellipsis' || /-webkit-line-clamp|line-clamp/.test(el.getAttribute('style') ?? '') || cs.getPropertyValue('-webkit-line-clamp') !== 'none' && cs.getPropertyValue('-webkit-line-clamp') !== '';
      // The text before pseudo-localizing it, so the label names what the source code says.
      const own = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim())?.textContent ?? el.innerText ?? el.textContent;
      const label = `${name(el)} “${(el.dataset.kitText ?? own).replace(/\s+/g, ' ').trim().slice(0, 30)}”`;
      const broken = hasText(el) ? brokenWord(el) : null;
      if (broken) found.push(`${label}: “${broken}” breaks mid-word across lines (box ${Math.round(box.width)} px)`);
      if (hasText(el) && !(el instanceof SVGElement) && overGraphic(el)) found.push(`${label}: sits over an SVG graphic`);
      if (el.scrollWidth > el.clientWidth + 1 && !scrollsX) {
        found.push(`${label}: scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}${clips && !ellipsis ? ' (text cut off, no ellipsis)' : ''}`);
      } else if (el.scrollHeight > el.clientHeight + 1 && !scrollsY && (clips || el.scrollHeight - el.clientHeight >= spill(cs))) {
        found.push(`${label}: scrollHeight ${el.scrollHeight} > clientHeight ${el.clientHeight}${clips && !ellipsis ? ' (text cut off, no ellipsis)' : ''}`);
      }
    }
  }
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) found.push(`page: scrolls sideways (${doc.scrollWidth} > ${doc.clientWidth})`);
  return found;
}
