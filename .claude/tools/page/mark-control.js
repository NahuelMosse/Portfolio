([n, color]) => {
  const el = document.querySelector(`[data-dc="${n}"]`);
  if (el) el.style.outline = color ? `4px solid ${color}` : '';
}
