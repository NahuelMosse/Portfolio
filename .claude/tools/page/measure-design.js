// Runs in the page: what the computed CSS says about type and about the response of the controls. Cheap and deterministic.
() => {
  const shown = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const families = new Set();
  const sizes = new Set();
  for (const e of document.body.querySelectorAll('*')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(e.tagName) || !shown(e)) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(e);
    const family = s.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
    sizes.add(Math.round(parseFloat(s.fontSize) * 10) / 10);
    // icon fonts, and the monospace of code, are not the page's type families
    if (/icon|symbols|awesome|glyph|material/.test(family) || (/mono/.test(family) && e.closest('code,pre,kbd,samp'))) continue;
    families.add(family);
  }
  const secs = (v) => Math.max(0, ...String(v).split(',').map((x) => (x.trim().endsWith('ms') ? parseFloat(x) / 1000 : parseFloat(x)) || 0));
  const painted = (c) => c !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(c);
  const buttonLike = (e) => {
    const s = getComputedStyle(e);
    const pad = parseFloat(s.paddingTop) > 0 && parseFloat(s.paddingLeft) > 0;
    return e.getAttribute('role') === 'button' || (pad && (painted(s.backgroundColor) || (parseFloat(s.borderTopWidth) > 0 && painted(s.borderTopColor))));
  };
  const isAction = (e) => (e.tagName === 'A' ? e.hasAttribute('href') && !e.closest('p') && buttonLike(e) : true);
  const controls = [...document.querySelectorAll('a[href],a[role=button],button,input:not([type=hidden]),select,textarea,summary,[role=button]')].filter((e) => shown(e) && isAction(e));
  const label = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : ''}`;
  // With its classes and text, so the gate can tell a control the card added from one main already had.
  // A control without text (an icon) takes the first text of its nearest ancestors: the form or bar it sits in.
  const named = (e) => {
    const firstText = (el) => document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 3) }).nextNode()?.textContent;
    let t = e.getAttribute('aria-label') || firstText(e) || e.value || '';
    for (let up = e.parentElement, i = 0; !t.trim() && up && i < 4; up = up.parentElement, i++) t = up.getAttribute('aria-label') || firstText(up) || '';
    const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter((c) => c && !/[:[\]/!]/.test(c)).slice(0, 6) : [];
    const head = `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${cls.map((c) => `.${c}`).join('')}`;
    t = t.replace(/\s+/g, ' ').trim().slice(0, 24);
    return t ? `${head} “${t}”` : head;
  };
  const moves = (e) => {
    const s = getComputedStyle(e);
    return (secs(s.transitionDuration) > 0 && s.transitionProperty !== 'none') || (s.animationName !== 'none' && secs(s.animationDuration) > 0);
  };
  // A native checkbox or radio hidden under a drawn one (`.checkbox__box`) answers through its label: what moves there counts.
  const proxied = (e) => {
    if (!(e.tagName === 'INPUT' && /^(checkbox|radio)$/.test(e.type))) return false;
    const r = e.getBoundingClientRect();
    if (getComputedStyle(e).opacity !== '0' && r.width > 2 && r.height > 2) return false;
    const label = e.closest('label') ?? (e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : null);
    return !!label && (moves(label) || [...label.querySelectorAll('*')].some((n) => n !== e && moves(n)));
  };
  const unanimated = controls.filter((e) => !moves(e) && !proxied(e)).map(named);
  // A select still on its placeholder option («Elegí un plan», value "") painted in the color of typed text reads as chosen,
  // when the page's inputs draw their own placeholder in another color.
  const inputs = [...document.querySelectorAll('input[placeholder]')].filter(shown);
  const typedColor = inputs[0] && getComputedStyle(inputs[0]).color;
  const hintColor = inputs[0] && getComputedStyle(inputs[0], '::placeholder').color;
  const selectHints = typedColor && hintColor !== typedColor
    ? [...document.querySelectorAll('select')].filter((s) => shown(s) && s.value === '' && getComputedStyle(s).color === typedColor).map(label)
    : [];
  return { families: [...families].sort(), sizes: [...sizes].sort((a, b) => a - b), controls: controls.length, controlLabels: controls.map(named), unanimated: [...new Set(unanimated)].slice(0, 8), unanimatedCount: unanimated.length, unanimatedLabels: unanimated, selectHints };
}
