// Runs in the page: the first family of the computed font-family of every shown text element, with its count and a sample.
() => {
  const found = new Map();
  const SEL = 'h1, h2, h3, h4, h5, h6, p, li, a, button, label, figcaption, blockquote, [data-wordmark], .wordmark, .logo';
  for (const el of document.querySelectorAll(SEL)) {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    const t = (el.innerText || el.getAttribute('aria-label') || '').trim();
    if (!t || r.width <= 0 || r.height <= 0 || cs.display === 'none' || cs.visibility === 'hidden') continue;
    const family = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
    const o = found.get(family) || { family, count: 0, sample: `${el.tagName.toLowerCase()} "${t.replace(/\s+/g, ' ').slice(0, 20)}"` };
    o.count++; found.set(family, o);
  }
  return [...found.values()];
}
