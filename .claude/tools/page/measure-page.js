// Runs in the page, scrolled to its middle: the label-value lists whose values do not share a column, the controls too
// short for a thumb, and how much of the viewport the bars that stay on screen cover.
({ touchMin, touchBelow }) => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || e.getAttribute('name') || e.tagName.toLowerCase()).replace(/\s+/g, ' ').trim().slice(0, 30);
  const tag = (e) => (typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : e.tagName.toLowerCase());
  // Starting points of a list of x values, 2 px apart at least.
  const starts = (xs) => xs.sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 2);
  const ragged = [];
  for (const dl of document.querySelectorAll('dl')) {
    if (!seen(dl)) continue;
    // Pairs whose value sits beside its label, by the column of the label: a list laid out in two columns is not ragged.
    const columns = new Map();
    for (const dt of dl.querySelectorAll('dt')) {
      let dd = dt.nextElementSibling;
      while (dd && dd.tagName !== 'DD' && dd.tagName !== 'DT') dd = dd.nextElementSibling;
      if (!dd || dd.tagName !== 'DD' || !seen(dt) || !seen(dd)) continue;
      const a = dt.getBoundingClientRect(); const b = dd.getBoundingClientRect();
      if (b.left < a.right - 1 || b.top >= a.bottom || b.bottom <= a.top) continue;
      const key = [...columns.keys()].find((x) => Math.abs(x - a.left) <= 2) ?? a.left;
      columns.set(key, [...(columns.get(key) ?? []), b.left]);
    }
    for (const lefts of columns.values()) {
      const points = starts([...lefts]);
      if (lefts.length >= 3 && points.length > 1) { ragged.push({ label: name(dl.querySelector('dt')), pairs: lefts.length, columns: points.length, spread: Math.round(points.at(-1) - points[0]) }); break; }
    }
  }
  const small = innerWidth >= touchBelow ? [] : [...document.querySelectorAll('button, select, summary, [role=button], input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range])')]
    .filter((e) => seen(e) && !e.closest('[inert],[aria-hidden=true]') && e.getBoundingClientRect().height < touchMin - 0.5)
    .map((e) => ({ name: name(e), height: Math.round(e.getBoundingClientRect().height) }));
  const positioned = (e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position);
  const stuck = (e) => {
    const s = getComputedStyle(e); const r = e.getBoundingClientRect();
    if (s.position === 'fixed') return true;
    const top = parseFloat(s.top); const bottom = parseFloat(s.bottom);
    return (!Number.isNaN(top) && Math.abs(r.top - top) < 1.5) || (!Number.isNaN(bottom) && Math.abs(innerHeight - r.bottom - bottom) < 1.5);
  };
  const bars = [...document.body.querySelectorAll('*')].filter((e) => positioned(e) && seen(e) && e.getBoundingClientRect().width >= innerWidth * 0.6 && stuck(e))
    .filter((e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (positioned(a)) return false; return true; });
  const spans = bars.map((e) => { const r = e.getBoundingClientRect(); return [Math.max(0, r.top), Math.min(innerHeight, r.bottom)]; }).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let covered = 0; let end = 0;
  for (const [a, b] of spans) if (b > end) { covered += b - Math.max(a, end); end = b; }
  const depth = Math.max(0, ...[...document.querySelectorAll('details')].map((d) => { let n = 0; for (let a = d; a; a = a.parentElement?.closest('details')) n++; return n; }));
  return { ragged, small, cover: covered / innerHeight, bars: bars.map(tag), depth, nestedTables: document.querySelectorAll('table table').length };
}
