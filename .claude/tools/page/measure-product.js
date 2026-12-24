// Runs in the page, at the top of the document: what makes a product screen read as a tool. A container is a box with a fill that differs from
// what is behind it, or a border on three or four sides (a hairline on one side is a divider, not a box).
() => {
  const vw = innerWidth; const vh = innerHeight;
  const rgba = (c) => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
  const shown = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw; };
  const all = [...document.body.querySelectorAll('*')].filter(shown);
  const behind = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const c = rgba(getComputedStyle(p).backgroundColor); if (c[3] > 0.04) return c; } return [255, 255, 255, 1]; };
  const full = (el) => {
    const s = getComputedStyle(el); const b = el.getBoundingClientRect();
    if (b.width < 100 || b.height < 40 || b.width >= 0.98 * vw) return false;
    const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== 'none' && rgba(s[`border${k}Color`])[3] > 0.04).length;
    const fill = rgba(s.backgroundColor); const under = behind(el);
    const filled = fill[3] > 0.04 && fill.slice(0, 3).some((v, i) => Math.abs(v - under[i]) > 6);
    const shadow = s.boxShadow !== 'none' && !/inset/.test(s.boxShadow) && parseFloat((s.boxShadow.match(/(-?[\d.]+)px/g) ?? [])[2] ?? '0') > 0;
    return sides >= 3 || filled || (shadow && sides >= 1);
  };
  const boxes = all.filter(full);
  const set = new Set(boxes);
  const depth = (el) => { let d = 0; for (let p = el; p && p !== document.body; p = p.parentElement) if (set.has(p)) d++; return d; };
  let nest = 0; let deepest = null;
  for (const el of boxes) { const d = depth(el); if (d > nest) { nest = d; deepest = el; } }
  const label = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  // Rows as boxes: three or more siblings of a list height, each a box, inside a box or each with a radius of 8 px or more.
  let rowBoxes = 0; let rowSample = null;
  for (const p of all) {
    const kids = [...p.children].filter((k) => shown(k) && set.has(k) && k.getBoundingClientRect().height >= 24 && k.getBoundingClientRect().height <= 140);
    if (kids.length < 3) continue;
    const inBox = [...(function* () { for (let a = p; a && a !== document.body; a = a.parentElement) yield a; })()].some((a) => set.has(a));
    const round = kids.every((k) => parseFloat(getComputedStyle(k).borderTopLeftRadius) >= 8);
    if (inBox || round) { rowBoxes += kids.length; rowSample ||= `${label(p)} > ${label(kids[0])} x${kids.length}`; }
  }
  const hueSet = new Set();
  for (const e of all) {
    const s = getComputedStyle(e);
    for (const c of [s.backgroundColor, e.children.length === 0 ? s.color : 'rgba(0,0,0,0)', s.borderTopColor]) {
      const [r, g, b, a] = rgba(c); if (a < 0.3) continue;
      const mx = Math.max(r, g, b) / 255; const mn = Math.min(r, g, b) / 255; const sat = mx - mn; if (sat < 0.25 || mx < 0.25) continue;
      const [R, G, B] = [r, g, b].map((v) => v / 255);
      let h = mx === R ? ((G - B) / sat) % 6 : mx === G ? (B - R) / sat + 2 : (R - G) / sat + 4;
      hueSet.add(Math.floor(((h * 60 + 360) % 360) / 30) % 12);
    }
  }
  const numeric = all.filter((e) => e.children.length === 0 && /\d/.test(e.textContent) && /^[\s\d.,:%+\-–−$€£kKmMgGbBsx/]+[A-Za-z%]{0,3}$/.test(e.textContent.trim()));
  // A number in a table cell is read down its column: aligned to the end of the cell, so units and decimals line up.
  const cellOf = (e) => e.closest('td,[role=cell],[role=gridcell]');
  const textRight = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); return rg.getBoundingClientRect().right; };
  const inCells = numeric.filter((e) => cellOf(e) && /^[\s\d$€£+\-–−(]/.test(e.textContent));
  const leftNumbers = inCells.filter((e) => {
    const c = cellOf(e); const s = getComputedStyle(c);
    return c.getBoundingClientRect().right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth) - textRight(e) > 2;
  });
  // What is laid out on the whole page, above the fold or below: the table of divs and the spacing are judged there.
  const rendered = [...document.body.querySelectorAll('*')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const drawn = new Set(rendered);
  // A table drawn with divs: five or more stacked siblings of one kind, each with three or more children whose columns line up,
  // outside a table or a grid role. A screen reader reads it as loose text, with no column header for a value.
  let divRows = 0; let divSample = null;
  for (const p of rendered) {
    if (p.closest('table,[role=table],[role=grid],[role=treegrid],form')) continue;
    const groups = new Map();
    for (const k of [...p.children].filter((c) => drawn.has(c))) { const key = `${k.tagName}.${[...k.classList].sort().join('.')}`; groups.set(key, [...(groups.get(key) ?? []), k]); }
    for (const rows of groups.values()) {
      if (rows.length < 5 || rows.some((r) => r.getAttribute('role') === 'row')) continue;
      const cols = rows.map((r) => [...r.children].filter((c) => drawn.has(c)).map((c) => Math.round(c.getBoundingClientRect().left)));
      if (cols.some((c) => c.length < 3)) continue;
      const tops = new Set(rows.map((r) => Math.round(r.getBoundingClientRect().top)));
      if (tops.size !== rows.length || new Set(rows.map((r) => Math.round(r.getBoundingClientRect().left))).size !== 1) continue;
      const n = Math.min(...cols.map((c) => c.length));
      let aligned = 0; for (let i = 0; i < n; i++) if (cols.every((c) => Math.abs(c[i] - cols[0][i]) <= 2)) aligned++;
      // Columns are side by side: a child wrapped under another (a list item's second line) shares its x and is not one.
      if (aligned >= 3 && new Set(cols[0].slice(0, n)).size >= 3) { divRows += rows.length; divSample ||= `${label(p)} > ${label(rows[0])} x${rows.length}`; }
    }
  }
  // The numbers of the whole page, not only the first viewport: a data screen whose values all wait below the fold.
  const NUMERIC = /^[\s\d.,:%+\-–−$€£kKmMgGbBsx/]+[A-Za-z%]{0,3}$/;
  const numeralsDoc = rendered.filter((e) => e.children.length === 0 && /\d/.test(e.textContent) && NUMERIC.test(e.textContent.trim())).length;
  // The layout spacing (margins, paddings, gaps of 8 px or more) of the page: on a 4 px grid, and most of it from a
  // handful of steps, the rhythm a dense screen is read by. What is under 8 px is the inside of a control, not layout.
  const spaces = [];
  for (const e of rendered) {
    const s = getComputedStyle(e);
    for (const k of ['marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'rowGap', 'columnGap']) {
      const v = parseFloat(s[k]); if (v >= 8 && v < 200) spaces.push(Math.round(v * 2) / 2);
    }
  }
  const offGrid = [...new Set(spaces.filter((v) => v % 4 !== 0))].sort((a, b) => a - b);
  const steps = new Map(); for (const v of spaces) steps.set(v, (steps.get(v) ?? 0) + 1);
  const topSix = [...steps.values()].sort((a, b) => b - a).slice(0, 6).reduce((t, c) => t + c, 0);
  const tabular = numeric.filter((e) => { const s = getComputedStyle(e); return /tabular/.test(s.fontVariantNumeric) || /mono|consolas|menlo|courier/i.test(s.fontFamily); }).length;
  const side = all.filter((e) => { const b = e.getBoundingClientRect(); return (e.tagName === 'ASIDE' || e.tagName === 'NAV' || /sidebar/i.test(String(e.className))) && b.left <= 4 && b.width >= 48 && b.width <= 340 && b.height >= 0.6 * vh; });
  const sideW = Math.max(0, ...side.map((e) => e.getBoundingClientRect().right));
  let minX = vw; let maxX = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !shown(el) || side.some((s) => s.contains(el))) continue;
    const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect();
    if (!r.width || r.top > vh || r.bottom < 0) continue;
    minX = Math.min(minX, r.left); maxX = Math.max(maxX, r.right);
  }
  // Dated idioms, read from computed styles: a bevelled inset well, a gradient on a bar, a glow around a small element, a segmented meter, a thick ring gauge with a shadow.
  const shadowsOf = (v) => [...v.matchAll(/(rgba?\([^)]*\))((?:\s+-?[\d.]+px){2,4})(\s+inset)?/g)].map((x) => ({ rgb: rgba(x[1]), blur: parseFloat(x[2].match(/-?[\d.]+/g)[2] ?? '0'), inset: !!x[3] }));
  const saturated = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255 >= 0.25;
  const dated = [];
  const mark = (kind, el) => dated.push(`${kind}: ${label(el)}`);
  for (const e of rendered) {
    const s = getComputedStyle(e); const b = e.getBoundingClientRect();
    const sh = shadowsOf(s.boxShadow); const drop = shadowsOf(s.filter);
    if (b.width >= 80 && b.height >= 24 && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.tagName) && sh.some((x) => x.inset && x.blur >= 3)) mark('bevelled inset well', e);
    const bar = b.height <= 32 && b.width >= 3 * b.height;
    if (bar && /repeating-linear-gradient/.test(s.backgroundImage)) mark('segmented meter', e);
    else if (bar && /linear-gradient/.test(s.backgroundImage) && (s.backgroundImage.match(/rgba?\(/g) ?? []).length >= 2) mark('gradient bar', e);
    if (b.width <= 24 && b.height <= 24 && [...sh.filter((x) => !x.inset), ...drop].some((x) => x.blur >= 6 && saturated(x.rgb))) mark('glow', e);
    const kids = [...e.children].filter((k) => drawn.has(k)).map((k) => k.getBoundingClientRect());
    if (kids.length >= 6 && kids.every((k) => k.width <= 14 && k.height >= 1.2 * k.width && k.height <= 40 && Math.abs(k.width - kids[0].width) < 1.5) && [...e.children].every((k) => rgba(getComputedStyle(k).backgroundColor)[3] > 0.04)) mark('segmented meter', e);
  }
  for (const c of document.querySelectorAll('svg circle')) {
    if (!(parseFloat(getComputedStyle(c).strokeWidth) >= 10)) continue;
    const chain = [c, c.parentElement, c.parentElement?.parentElement].filter(Boolean);
    if (chain.some((a) => { const st = getComputedStyle(a); return /drop-shadow/.test(st.filter) || shadowsOf(st.boxShadow).some((x) => !x.inset && x.blur >= 6); })) mark('thick ring gauge with shadow', c);
  }
  // The shape of what is drawn, free of color: where each box sits (a 24 x 24 grid of the viewport) and how it is formed (radius class, shadow, sides of border).
  const formOf = (el) => {
    const s = getComputedStyle(el); const r = parseFloat(s.borderTopLeftRadius) || 0; const h = el.getBoundingClientRect().height;
    const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== 'none').length;
    return `r${r === 0 ? 0 : r >= h / 2 ? 'pill' : r < 4 ? 1 : r < 8 ? 2 : r < 16 ? 3 : 4}.s${s.boxShadow === 'none' ? 0 : 1}.b${sides}`;
  };
  const cell = (v, total) => Math.round((v / total) * 24);
  const shape = {
    layout: [...new Set(boxes.slice(0, 80).map((el) => { const b = el.getBoundingClientRect(); return [cell(b.left, vw), cell(b.top, vh), cell(b.width, vw), cell(b.height, vh)].join('.'); }))],
    form: boxes.slice(0, 80).map(formOf),
  };
  const avail = vw - sideW;
  return {
    span: maxX > minX ? +((maxX - minX) / avail).toFixed(3) : 0, sidebar: Math.round(sideW),
    cardNest: nest, cardCount: boxes.length, nestAt: deepest ? label(deepest) : null, rowBoxes, rowSample,
    hues: hueSet.size, blur: all.filter((e) => { const v = getComputedStyle(e).backdropFilter; return v && v !== 'none'; }).length,
    gradients: all.filter((e) => /gradient/.test(getComputedStyle(e).backgroundImage)).length,
    numerals: numeric.length, tabular,
    cellNumerals: inCells.length, leftNumbers: leftNumbers.length, leftSample: leftNumbers[0] ? `${label(cellOf(leftNumbers[0]))} “${leftNumbers[0].textContent.trim()}”` : null,
    divRows, divSample, numeralsDoc, dated: dated.length, datedSample: dated.slice(0, 3), shape,
    spaces: spaces.length, onGrid: spaces.filter((v) => v % 4 === 0).length, spaceValues: steps.size, topSix, offGrid: offGrid.slice(0, 8),
  };
}
