() => {
  window.__lcp = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lcp.push(e))).observe({ type: 'largest-contentful-paint', buffered: true }); } catch { /* no LCP */ }
}
