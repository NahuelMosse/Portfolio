// Runs in the page: each autoplaying looping video that shows in the first viewport.
async () => {
  const shown = [...document.querySelectorAll('video')].filter((v) => {
    const r = v.getBoundingClientRect(); const cs = getComputedStyle(v);
    return v.loop && (v.autoplay || v.hasAttribute('autoplay')) && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && cs.display !== 'none' && cs.visibility !== 'hidden';
  });
  const out = [];
  for (const v of shown) {
    if (v.readyState < 1) await new Promise((done) => { v.addEventListener('loadedmetadata', done, { once: true }); setTimeout(done, 4000); });
    out.push({ src: v.currentSrc || v.src || v.querySelector('source')?.src || '', duration: Number.isFinite(v.duration) ? v.duration : null });
  }
  return out;
}
