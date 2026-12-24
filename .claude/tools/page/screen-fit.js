// Runs in the page, with the width and height of the window: how far the document scrolls sideways and what sticks out, and the height of each section.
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
  return { overflow, wide, sections };
}
