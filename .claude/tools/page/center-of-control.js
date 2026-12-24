(n) => {
  const el = document.querySelector(`[data-dc="${n}"]`);
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: Math.min(innerWidth - 1, Math.max(1, r.left + r.width / 2)), y: Math.min(innerHeight - 1, Math.max(1, r.top + r.height / 2)) };
}
