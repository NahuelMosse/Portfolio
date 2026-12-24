// Runs in the page, at scroll 0: the pinned ranges in scroll px (sticky blocks of half a viewport or more, ScrollTrigger pins) and the total scroll.
() => {
  const vh = innerHeight;
  const total = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - vh;
  const docTop = (el) => el.getBoundingClientRect().top + scrollY;
  const label = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  const pins = [];
  for (const t of window.ScrollTrigger?.getAll?.() ?? []) if (t.pin) pins.push({ kind: 'ScrollTrigger', label: label(t.pin), start: Math.round(t.start), end: Math.round(t.end) });
  for (const el of document.body.querySelectorAll('*')) {
    if (getComputedStyle(el).position !== 'sticky' || !el.parentElement) continue;
    const h = el.getBoundingClientRect().height;
    if (h < 0.5 * vh) continue;
    const top = parseFloat(getComputedStyle(el).top) || 0;
    const start = Math.round(docTop(el.parentElement) - top); const end = Math.round(docTop(el.parentElement) + el.parentElement.offsetHeight - h - top);
    if (end - start >= 0.25 * vh) pins.push({ kind: 'sticky', label: label(el), start, end });
  }
  return { pins, total };
}
