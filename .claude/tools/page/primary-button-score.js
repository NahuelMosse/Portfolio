(n) => {
  if (!/^(A|BUTTON)$/.test(n.tagName) && n.getAttribute('role') !== 'button') return 0;
  const r = n.getBoundingClientRect();
  if (r.top + scrollY >= innerHeight || r.width < 2 || r.height < 2) return 0;
  const m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
  const alpha = m.length > 3 ? m[3] : 1;
  return alpha > 0.5 ? Math.round(r.width * r.height) : 0;
}
