// Runs in the page: puts control `n` in a state by its attributes (`aria-*`, `data-state`, `checked`, `disabled`) without firing the
// app's handlers; `original` puts back what it had.
([n, want]) => {
  const el = document.querySelector(`[data-kit-sel="${n}"]`);
  const keep = (window.__kitSel ??= {});
  // Base UI styles its states by presence attributes (`data-active`, `data-pressed`, `data-checked`, `data-disabled`), not by aria.
  const flags = { 'aria-selected': ['data-active', 'data-selected'], 'aria-pressed': ['data-pressed'], 'aria-checked': ['data-checked'] };
  const names = ['aria-pressed', 'aria-checked', 'aria-selected', 'data-state', 'aria-disabled', 'disabled', 'data-unchecked', 'data-disabled', ...Object.values(flags).flat()];
  if (!keep[n]) keep[n] = { attrs: names.map((a) => [a, el.getAttribute(a)]), checked: el.checked };
  const o = keep[n];
  for (const [a, v] of o.attrs) { if (v === null) el.removeAttribute(a); else el.setAttribute(a, v); }
  if ('checked' in el) el.checked = o.checked;
  if (want === 'original') { delete keep[n]; return; }
  const on = want === 'selected';
  for (const a of ['aria-pressed', 'aria-checked', 'aria-selected']) if (el.hasAttribute(a)) el.setAttribute(a, String(on));
  const ds = el.getAttribute('data-state');
  if (['on', 'off'].includes(ds)) el.setAttribute('data-state', on ? 'on' : 'off');
  if (['checked', 'unchecked'].includes(ds)) el.setAttribute('data-state', on ? 'checked' : 'unchecked');
  if ('checked' in el) el.checked = on;
  for (const [aria, data] of Object.entries(flags)) {
    if (!el.hasAttribute(aria) && !data.some((d) => el.hasAttribute(d))) continue;
    for (const d of data) { if (on) el.setAttribute(d, ''); else el.removeAttribute(d); }
  }
  if (el.hasAttribute('data-checked') || el.hasAttribute('data-unchecked')) { if (on) el.removeAttribute('data-unchecked'); else el.setAttribute('data-unchecked', ''); }
  if (want === 'disabled') { el.setAttribute('aria-disabled', 'true'); el.setAttribute('data-disabled', ''); if ('disabled' in el) el.disabled = true; }
}
