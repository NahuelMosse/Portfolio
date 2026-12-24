// Runs in the page: the canvases that show in the viewport (32 px or more, not hidden, not at opacity 0).
() => [...document.querySelectorAll('canvas')].flatMap((el) => {
  const r = el.getBoundingClientRect();
  let alpha = 1; let seen = true;
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') seen = false; alpha *= parseFloat(cs.opacity); }
  const l = Math.max(0, r.left); const t = Math.max(0, r.top); const w = Math.min(innerWidth, r.right) - l; const h = Math.min(innerHeight, r.bottom) - t;
  return seen && alpha >= 0.05 && w * h >= 0.04 * innerWidth * innerHeight ? [{ label: `canvas${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''} ${Math.round(r.width)}x${Math.round(r.height)}`, l, t, w, h }] : [];
})
