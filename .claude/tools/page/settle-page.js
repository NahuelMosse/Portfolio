(cap) => new Promise((done) => {
  const t0 = performance.now();
  let last = performance.now();
  const mo = new MutationObserver(() => { last = performance.now(); });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style', 'class'] });
  const finite = () => document.getAnimations().some((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming?.().endTime));
  const tick = () => {
    const now = performance.now();
    if (now - t0 > cap || (!finite() && now - last > 400)) { mo.disconnect(); done(); } else setTimeout(tick, 100);
  };
  tick();
})
