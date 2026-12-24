// Runs in the page: scrolls to y through Lenis when the page exposes it, else window.scrollTo, then lets ScrollTrigger read the position.
(y) => {
  const lenis = window.lenis || window.__lenis;
  if (lenis && typeof lenis.scrollTo === 'function') lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
  window.ScrollTrigger?.update?.();
}
