// Runs in the page: tags every selectable control (`data-kit-sel`) and the element that shows it (`data-kit-selm`: the control, or
// its label for an input) and lists the ones a person can toggle. A control that starts disabled has no selected state to see.
() => {
  const out = [];
  for (const el of document.querySelectorAll('[aria-pressed],[aria-checked],[aria-selected],input[type=checkbox],input[type=radio]')) {
    if (el.matches(':disabled,[aria-disabled=true]')) continue;
    const target = el instanceof HTMLInputElement ? (el.labels?.[0] ?? el.closest('label')) : el;
    if (!target) continue;
    const r = target.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) continue;
    const n = out.length;
    el.setAttribute('data-kit-sel', String(n));
    target.setAttribute('data-kit-selm', String(n));
    const text = (target.textContent || '').trim().slice(0, 30);
    out.push({ n, label: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${text ? ` "${text}"` : ''}` });
  }
  return out;
}
