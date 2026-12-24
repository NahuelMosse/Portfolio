() => new Promise((done) => {
  const frames = [];
  try {
    new PerformanceObserver((list) => frames.push(...list.getEntries().map((e) => Math.round(e.duration)))).observe({ type: 'long-animation-frame', buffered: false });
  } catch { done(null); return; }
  let y = 0;
  const step = () => {
    y += innerHeight / 2;
    window.scrollTo(0, y);
    if (y < document.body.scrollHeight) setTimeout(step, 120); else setTimeout(() => { window.scrollTo(0, 0); done(frames.filter((d) => d > 50)); }, 400);
  };
  step();
})
