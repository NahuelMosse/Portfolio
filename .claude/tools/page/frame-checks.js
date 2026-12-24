({ MIN_TEXT_PX }) => {
  const SMALL_OK = new Set(['LABEL', 'TH', 'CAPTION', 'FIGCAPTION', 'LEGEND']);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE', 'HEAD']);
  const rectOf = (el) => el.getBoundingClientRect();
  const visible = (el, r) => {
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0 &&
      r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const smallText = [];
  const clipped = [];
  const boxes = [];
  const canvases = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (SKIP.has(el.tagName)) continue;
    const r = rectOf(el);
    if (!visible(el, r)) continue;
    const s = getComputedStyle(el);
    const area = (Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    if (hasText(el)) {
      const size = parseFloat(s.fontSize);
      const text = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
      if (size < MIN_TEXT_PX && !(SMALL_OK.has(el.tagName) && size >= 13)) smallText.push(`"${text}" ${Math.round(size * 10) / 10} px`);
      if (/hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) clipped.push(`"${text}"`);
      boxes.push(r);
    } else if (/^(IMG|SVG|VIDEO|CANVAS|PICTURE|IFRAME)$/i.test(el.tagName)) boxes.push(r);
    else if (el !== document.documentElement && el !== document.body &&
      (!/^none(\s*,\s*none)*$/.test(s.backgroundImage) || !/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)|transparent/.test(s.backgroundColor)) &&
      area < innerWidth * innerHeight * 0.9) boxes.push(r);
    if (el.tagName === 'CANVAS') {
      const x = Math.max(r.left, 0), y = Math.max(r.top, 0);
      canvases.push({ x, y, width: Math.min(r.right, innerWidth) - x, height: Math.min(r.bottom, innerHeight) - y });
    }
  }
  const COLS = 48, ROWS = 30;
  let covered = 0;
  for (let i = 0; i < COLS; i++) {
    for (let j = 0; j < ROWS; j++) {
      const cx = ((i + 0.5) / COLS) * innerWidth, cy = ((j + 0.5) / ROWS) * innerHeight;
      if (boxes.some((r) => cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom)) covered++;
    }
  }
  return { smallText, clipped, canvases, coverage: covered / (COLS * ROWS) };
}
