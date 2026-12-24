// Runs in the page: the per-channel standard deviation of a PNG (base64).
async (b64) => {
  const img = new Image(); img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas'); c.width = Math.min(64, img.naturalWidth); c.height = Math.min(64, img.naturalHeight);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data; const n = d.length / 4;
  let worst = 0;
  for (let ch = 0; ch < 3; ch++) {
    let m = 0; for (let k = ch; k < d.length; k += 4) m += d[k]; m /= n;
    let v = 0; for (let k = ch; k < d.length; k += 4) v += (d[k] - m) ** 2;
    worst = Math.max(worst, Math.sqrt(v / n));
  }
  return worst;
}
