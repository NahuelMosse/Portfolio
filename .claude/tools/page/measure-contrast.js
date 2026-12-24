// Runs in the page: the colors, size and weight of the first element of each selector. The background is the
// effective one: the element's own and each ancestor's, up to the first opaque one (white under the page),
// composited from the bottom. Any CSS color is read through a canvas, so oklch(), color-mix() and the rest arrive as sRGB.
// The elements that carry a status or an error are measured on every step whether or not they were declared: `[role=alert]`,
// `[aria-live]`, `[aria-invalid=true]` and what the fields' `aria-describedby` points to. Only the ones that show something.
([selectors, withStatus, measureDisabled]) => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (value) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return a === 0 ? [0, 0, 0, 0] : [r, g, b, a / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => Math.round(top[i] * top[3] + under[i] * (1 - top[3])));
  // A box with text is not enough: `visibility: hidden` and `opacity: 0` keep the box and show nothing.
  const shows = (e) => {
    const r = e.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0 && (e.textContent.trim() || e.value))) return false;
    if (getComputedStyle(e).visibility !== 'visible') return false;
    for (let a = e; a && a.nodeType === 1; a = a.parentElement) if (parseFloat(getComputedStyle(a).opacity) === 0) return false;
    return true;
  };
  const nameOf = (e) => (e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${e.getAttribute('role') ? `[role=${e.getAttribute('role')}]` : ''}`);
  const busy = (e) => e.matches('[aria-busy=true]') || !!e.closest('[aria-busy=true]') || /(…|\.\.\.)\s*$/.test(e.textContent || e.value || '');
  const entries = selectors.map((selector) => ({ selector, el: document.querySelector(selector) }));
  if (withStatus) {
    const found = new Set([...document.querySelectorAll('[role=alert],[role=status],[aria-live],[aria-invalid=true]')]);
    for (const field of document.querySelectorAll('[aria-describedby]')) {
      for (const id of field.getAttribute('aria-describedby').split(/\s+/).filter(Boolean)) { const target = document.getElementById(id); if (target) found.add(target); }
    }
    for (const el of document.querySelectorAll('button,[role=button],input[type=submit]')) if (busy(el)) found.add(el);
    for (const el of found) if (shows(el) && !entries.some((e) => e.el === el)) entries.push({ selector: nameOf(el), el, auto: true });
  }
  return entries.map(({ selector, el, auto }) => {
    if (!el) return { selector, found: false };
    // An empty live region waiting for its message has no text to read at this step.
    if (!shows(el)) return { selector, found: true, auto, skipped: 'no text shown at this step' };
    // WCAG exempts inactive controls; a control disabled while it works («Enviando…») still says something the person reads.
    if (!measureDisabled && (el.matches(':disabled,[aria-disabled=true]') || el.closest('[aria-disabled=true]')) && !busy(el)) return { selector, found: true, auto, skipped: 'disabled' };
    const style = getComputedStyle(el);
    const layers = [];
    let approximate = false;
    for (let node = el; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      const layer = rgba(s.backgroundColor);
      if (!/^none(\s*,\s*none)*$/.test(s.backgroundImage)) approximate = true;
      if (layer[3] > 0) layers.push(layer);
      if (layer[3] === 1) break;
    }
    const own = rgba(style.backgroundColor)[3] > 0;
    let background = [255, 255, 255];
    let under = background;
    layers.reverse().forEach((layer, i) => { background = over(layer, background); if (!own || i < layers.length - 1) under = background; });
    let color = over(rgba(style.color), background);
    // Opacity fades the text and its ground into what lies beneath (a disabled «Enviando…» at .7 is paler than its colors say).
    let fade = 1;
    for (let node = el; node; node = node.parentElement) fade *= parseFloat(getComputedStyle(node).opacity);
    if (fade < 1) {
      const mix = (c) => c.map((v, i) => Math.round(v * fade + under[i] * (1 - fade)));
      color = mix(color);
      background = mix(background);
    }
    return { selector, auto, found: true, color, background, fontSize: parseFloat(style.fontSize), fontWeight: Number(style.fontWeight) || 400, approximate };
  });
}
