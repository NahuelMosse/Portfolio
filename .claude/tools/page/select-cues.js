// Runs in the page: what tells a state apart besides its colors.
(n) => {
  const el = document.querySelector(`[data-kit-selm="${n}"]`);
  const s = getComputedStyle(el);
  const pseudo = (p) => getComputedStyle(el, p).content;
  return { weight: s.fontWeight, decoration: s.textDecorationLine, border: `${s.borderTopStyle} ${s.borderTopWidth}`, outline: `${s.outlineStyle} ${s.outlineWidth}`, shadow: s.boxShadow, text: (el.textContent || '').trim(), icons: el.querySelectorAll('svg,img').length, before: pseudo('::before'), after: pseudo('::after') };
}
