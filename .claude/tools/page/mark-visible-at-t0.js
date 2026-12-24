// Runs in the page right after load: which images are painted and in view at t0.
() => {
  window.__t0 = [...document.querySelectorAll('img')].filter((i) => {
    const r = i.getBoundingClientRect(); const cs = getComputedStyle(i);
    let op = 1; for (let e = i; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && cs.visibility !== 'hidden' && cs.display !== 'none' && op > 0.05;
  }).map((i) => `${i.tagName.toLowerCase()}${i.id ? `#${i.id}` : ''}${i.classList.length ? `.${[...i.classList].slice(0, 2).join('.')}` : ''} ${(i.getAttribute('alt') || (i.currentSrc || '').split('/').pop() || '').slice(0, 24)}`);
}
