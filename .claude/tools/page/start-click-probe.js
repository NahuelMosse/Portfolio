// Runs in the page: starts the baseline window for one control. Everything the page does on its own in that window (a smooth-scroll
// library writing styles on every frame, idle animations, a scroll) is recorded as a key and does not count as the click's effect.
(n) => {
  const S = window.__dcS = { n, phase: 'base', baseKeys: new Set(), fresh: 0, ids: new WeakMap(), next: 1, clip: 0, baseAnims: false, baseScroll: false };
  const id = (t) => { if (!S.ids.has(t)) S.ids.set(t, S.next++); return S.ids.get(t); };
  const vars = () => {
    const o = {};
    for (const el of [document.documentElement, document.body]) for (const k of el.style) if (k.startsWith('--')) o[`${el.tagName}${k}`] = el.style.getPropertyValue(k);
    return o;
  };
  S.vars0 = vars(); S.vars = vars; S.baseVars = new Set();
  // The control's own state: its attributes (not the sweep's mark or an inline style) and its text. A flipped `aria-pressed`, a new label
  // or a class swap is an effect even when the page was still settling the previous click in the baseline window.
  window.__dcOwn = (e) => (e ? `${[...e.attributes].filter((a) => a.name !== 'data-dc' && a.name !== 'style').map((a) => `${a.name}=${a.value}`).join('|')}#${e.textContent}` : '');
  window.__dcObs?.disconnect();
  window.__dcObs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes' && m.attributeName === 'data-dc') continue;
      const key = `${id(m.target)}|${m.type}|${m.attributeName || ''}`;
      if (S.phase === 'base') S.baseKeys.add(key); else if (!S.baseKeys.has(key)) S.fresh++;
    }
  });
  window.__dcObs.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  S.anims0 = new Set(document.getAnimations());
  if (navigator.clipboard && !navigator.clipboard.__dcWrapped) {
    for (const fn of ['writeText', 'write']) {
      const orig = navigator.clipboard[fn]?.bind(navigator.clipboard);
      if (orig) navigator.clipboard[fn] = (...a) => { window.__dcS.clip++; return orig(...a).catch(() => {}); };
    }
    navigator.clipboard.__dcWrapped = true;
  }
  if (!document.__dcCopy) { document.__dcCopy = true; document.addEventListener('copy', () => { window.__dcS.clip++; }, true); }
  const el = document.querySelector(`[data-dc="${n}"]`);
  S.y0 = scrollY; S.x0 = scrollX;
  S.own = window.__dcOwn(el);
  return { y: scrollY, x: scrollX, active: document.activeElement && document.activeElement.getAttribute('data-dc'), href: location.href, el: Boolean(el) };
}
