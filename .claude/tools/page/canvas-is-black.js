async (b64) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
  const step = Math.max(1, Math.floor(data.length / 4 / 400));
  for (let p = 0; p < data.length / 4; p += step) if (Math.max(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]) > 20) return false;
  return true;
}
