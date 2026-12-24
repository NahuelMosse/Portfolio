// Runs in the page: decodes a PNG (base64) and returns, for each box [l, t, r, b] in CSS px, the mean rgb of the pixels inside it.
async ({ b64, boxes, scale }) => {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  return boxes.map(([l, t, r, b]) => {
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(l * scale)), Math.max(0, Math.floor(t * scale)), Math.min(c.width, Math.ceil(r * scale)), Math.min(c.height, Math.ceil(b * scale))];
    if (x1 <= x0 || y1 <= y0) return null;
    const d = x.getImageData(x0, y0, x1 - x0, y1 - y0).data; const step = Math.max(1, Math.floor(d.length / 4 / 200)) * 4; const s = [0, 0, 0]; let n = 0;
    for (let k = 0; k < d.length; k += step) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2]; n++; }
    return s.map((v) => v / n);
  });
}
