() => {
  const els = [...document.querySelectorAll('section, [data-section]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; });
  els.forEach((e, i) => e.setAttribute('data-design-round', String(i)));
  return els.length;
}
