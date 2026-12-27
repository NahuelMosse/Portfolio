// Runs in the page, with the width and height of the window: how far the document scrolls sideways and what sticks out, the height of each
// section, and the links and buttons a click cannot reach because something of the page lies over them.
// A section that wraps another of half a screen or more is a wrapper, not a section; one that holds a sticky block of half a screen or
// more is `pinned`: its height is scroll length, not content. A page with no <section> is read by the blocks of its main or body.
({ width, height }) => {
  const root = document.documentElement;
  const shown = (e) => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && e.getBoundingClientRect().width > 0; };
  const nameOf = (e, i) => {
    const said = e.id ? `#${e.id}` : e.getAttribute('data-section') || (e.querySelector('h1, h2, h3')?.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return said || (e.classList[0] ? `.${e.classList[0]}` : `section ${i + 1}`);
  };
  const edge = Math.min(root.clientWidth, width);
  const overflow = Math.max(0, root.scrollWidth - edge);
  const wide = [];
  if (overflow > 1) {
    const clipped = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
    for (const e of document.body.querySelectorAll('*')) {
      if (wide.length === 3) break;
      if (e.getBoundingClientRect().right + scrollX <= edge + 1 || !shown(e) || clipped(e)) continue;
      wide.push(e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ''}`);
    }
  }
  const half = (e) => e.getBoundingClientRect().height >= height / 2;
  let found = [...document.querySelectorAll('section, [data-section]')].filter(shown);
  if (!found.length) found = [...(document.querySelector('main') ?? document.body).children].filter((e) => !e.matches('header, nav, footer, script, style') && shown(e));
  const sections = found.filter((s) => !found.some((o) => o !== s && s.contains(o) && half(o))).map((s, i) => ({
    name: nameOf(s, i),
    height: Math.round(s.getBoundingClientRect().height),
    pinned: [...s.querySelectorAll('*')].some((e) => getComputedStyle(e).position === 'sticky' && half(e)),
  }));
  // Fixed and sticky layers pass over the content as it scrolls, and a pinned scene stacks its steps: neither hides a link for good.
  const layered = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(p).position)) return true; return false; };
  const cutAway = (e, x, y) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (getComputedStyle(p).overflow !== 'visible' && (x < r.left || x > r.right || y < r.top || y > r.bottom)) return true;
    }
    return false;
  };
  const over = (e) => {
    const r = [...e.getClientRects()].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!r || r.width < 8 || r.height < 8) return null;
    const hits = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.7], [0.8, 0.7]].map(([fx, fy]) => {
      const x = r.left + r.width * fx; const y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || cutAway(e, x, y)) return null;
      const top = document.elementFromPoint(x, y);
      return top && !e.contains(top) && !top.contains(e) && !layered(top) && !(top.closest('label')?.control === e) ? top : null;
    });
    return hits.filter(Boolean).length >= 3 ? hits.find(Boolean) : null;
  };
  const tagOf = (e) => (e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ''}`);
  const from = { left: scrollX, top: scrollY };
  const covered = [];
  for (const e of document.querySelectorAll('a[href], button')) {
    if (covered.length === 5) break;
    if (e.disabled || e.closest('[inert]') || getComputedStyle(e).pointerEvents === 'none' || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || layered(e)) continue;
    e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const by = over(e);
    if (by) covered.push(`«${(e.innerText || e.getAttribute('aria-label') || tagOf(e)).replace(/\s+/g, ' ').trim().slice(0, 40)}» under ${tagOf(by)}`);
  }
  scrollTo({ ...from, behavior: 'instant' });
  return { overflow, wide, sections, covered };
}
