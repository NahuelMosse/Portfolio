(n) => {
  if (n.disabled || n.getAttribute('aria-disabled') === 'true') return false;
  const target = n.matches('input') && getComputedStyle(n).opacity === '0' ? n.closest('label') ?? n : n;
  for (let e = target; e; e = e.parentElement) {
    const c = getComputedStyle(e);
    if (c.opacity === '0' || c.visibility === 'hidden' || c.display === 'none') return false;
  }
  const r = target.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}
