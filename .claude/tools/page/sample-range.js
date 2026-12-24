// Runs in the page: like `sampleUnder`, but for each box the darkest and lightest tenth of the pixels (rgb at the 10th and 90th percentile of
// luminance) and the relative-luminance gap between them: a photo or a gradient behind the text has a wide one, a flat surface none.
async ({ b64, boxes, scale }) => {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = (p) => 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]);
  return boxes.map(([l, t, r, b]) => {
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(l * scale)), Math.max(0, Math.floor(t * scale)), Math.min(c.width, Math.ceil(r * scale)), Math.min(c.height, Math.ceil(b * scale))];
    if (x1 <= x0 || y1 <= y0) return null;
    const d = x.getImageData(x0, y0, x1 - x0, y1 - y0).data; const step = Math.max(1, Math.floor(d.length / 4 / 400)) * 4; const px = [];
    for (let k = 0; k < d.length; k += step) px.push([d[k], d[k + 1], d[k + 2]]);
    px.sort((p, q) => lum(p) - lum(q));
    const lo = px[Math.floor((px.length - 1) * 0.1)]; const hi = px[Math.floor((px.length - 1) * 0.9)];
    return { lo, hi, spread: lum(hi) - lum(lo) };
  });
}
