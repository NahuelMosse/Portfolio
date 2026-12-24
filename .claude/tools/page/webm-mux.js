({ width, height, fps }) => {
  // A WebM writer over the browser's own VP9 encoder: frames come in as JPEG, go out as one .webm with a constant frame rate.
  const CLUSTER_MS = 5000;
  const KEY_EVERY = 100;
  const MAX_QUEUE = 8;
  const chunks = [];
  const failures = [];
  let tick = 0;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({ data, key: chunk.type === 'key', ms: Math.round(chunk.timestamp / 1000) });
    },
    error: (e) => failures.push(String(e)),
  });
  encoder.configure({ codec: 'vp09.00.10.08', width, height, bitrate: 4_000_000, framerate: fps });

  const bytes = (n) => {
    const out = [];
    do { out.unshift(n % 256); n = Math.floor(n / 256); } while (n > 0);
    return out;
  };
  const sizeOf = (n) => {
    for (let len = 1; len <= 8; len++) {
      if (n < 2 ** (7 * len) - 1) {
        const out = [];
        let v = n;
        for (let i = 0; i < len; i++) { out.unshift(v % 256); v = Math.floor(v / 256); }
        out[0] |= 1 << (8 - len);
        return out;
      }
    }
    throw new Error('element too large');
  };
  const join = (parts) => {
    const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  };
  const el = (id, ...payload) => {
    const body = join(payload.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p))));
    return join([Uint8Array.from(bytes(id)), Uint8Array.from(sizeOf(body.length)), body]);
  };
  const num = (id, n) => el(id, bytes(n));
  const text = (id, s) => el(id, new TextEncoder().encode(s));
  const float64 = (id, f) => {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, f);
    return el(id, b);
  };

  const cluster = (group) => {
    const start = group[0].ms;
    const blocks = group.map((c) => {
      const head = new Uint8Array(4);
      head[0] = 0x81;
      new DataView(head.buffer).setInt16(1, c.ms - start);
      head[3] = c.key ? 0x80 : 0;
      return el(0xa3, head, c.data);
    });
    return el(0x1f43b675, num(0xe7, start), ...blocks);
  };

  const build = () => {
    const groups = [];
    for (const c of chunks) {
      const last = groups.at(-1);
      if (!last || (c.key && c.ms - last[0].ms >= CLUSTER_MS)) groups.push([c]);
      else last.push(c);
    }
    const header = el(0x1a45dfa3, num(0x4286, 1), num(0x42f7, 1), num(0x42f2, 4), num(0x42f3, 8), text(0x4282, 'webm'), num(0x4287, 4), num(0x4285, 2));
    const info = el(0x1549a966, num(0x2ad7b1, 1_000_000), float64(0x4489, (chunks.at(-1).ms + 1000 / fps)), text(0x4d80, 'kit'), text(0x5741, 'kit'));
    const tracks = el(0x1654ae6b, el(0xae, num(0xd7, 1), num(0x73c5, 1), num(0x83, 1), text(0x86, 'V_VP9'), el(0xe0, num(0xb0, width), num(0xba, height))));
    return join([header, el(0x18538067, info, tracks, ...groups.map(cluster))]);
  };

  const add = async (b64, count) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
    for (let k = 0; k < count; k++, tick++) {
      while (encoder.encodeQueueSize > MAX_QUEUE) await new Promise((r) => setTimeout(r, 5));
      const frame = new VideoFrame(bitmap, { timestamp: Math.round((tick * 1_000_000) / fps) });
      encoder.encode(frame, { keyFrame: tick % KEY_EVERY === 0 });
      frame.close();
    }
    bitmap.close();
    if (failures.length) throw new Error(failures[0]);
  };

  const finish = async () => {
    await encoder.flush();
    encoder.close();
    if (failures.length) throw new Error(failures[0]);
    if (!chunks.length) throw new Error('the encoder produced no frames');
    const url = await new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.readAsDataURL(new Blob([build()]));
    });
    return url.slice(url.indexOf(',') + 1);
  };
  return { add, finish };
}
