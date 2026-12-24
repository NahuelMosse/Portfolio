() => new Promise((done) => {
  const until = performance.now() + 3000;
  let last = performance.now();
  let onTime = 0;
  const tick = (ts) => {
    onTime = ts - last <= 40 ? onTime + 1 : 0;
    last = ts;
    if (onTime >= 10 || ts > until) done(); else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})
