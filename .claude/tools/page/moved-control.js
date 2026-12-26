// Runs in the page after the click on control n, with what `track-controls` noted: waits for the layout to rest and returns the control
// that moved, `{ selector, dx, dy }`: the one clicked if it did, else the one around it that moved the most. Null when none did, or when the
// question does not apply: another screen or language, the clicked control gone, the controls in another order, a page that never rests.
async (n) => {
  const MOVED_PX = 4;
  const T = window.__dcT;
  if (!T || T.n !== n) return null;
  const now = (e) => T.current(e);
  const elsewhere = () => location.pathname !== T.path || document.documentElement.lang !== T.lang || !T.visible(now(T.el));
  const read = () => JSON.stringify(T.tracked.map((c) => T.boxes(now(c.e)).layout));
  const animating = () => document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
  let last = ''; let rested = 0;
  for (let i = 0; i < 25 && (rested < 2 || animating()); i++) {
    const places = read();
    rested = places === last ? rested + 1 : 0;
    last = places;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (rested < 2 || elsewhere()) return null;
  const own = T.tracked.find((c) => c.e === T.el);
  for (const c of T.tracked) c.e = now(c.e);
  const left = T.tracked.filter((c) => T.visible(c.e));
  if (left.some((c, i) => i > 0 && !(left[i - 1].e.compareDocumentPosition(c.e) & Node.DOCUMENT_POSITION_FOLLOWING))) return null;
  const around = T.others();
  // Controls that came or went around the group mean a list changed (a filter, a page of results): what is left takes another place.
  const sameBlock = around.length === T.before.length && around.every((e, i) => e === now(T.before[i]));
  const moved = [];
  for (const c of left) {
    if (!c.still || !(c.near || sameBlock)) continue;
    const to = T.boxes(c.e);
    const seen = T.shift(c.at.view, to.view);
    const [dx, dy] = T.shift(c.at.layout, to.layout).map((d, axis) => (Math.abs(d) > MOVED_PX && Math.abs(seen[axis]) > MOVED_PX ? Math.round(d) : 0));
    if (!dx && !dy) continue;
    // What opens pushes what is under it. A tab or an option opens nothing: the button under its panel stays.
    const under = own && c.at.layout[2] >= own.at.layout[3] - 1;
    if (c !== own && under && !dx && (c.near || !T.chooses)) continue;
    moved.push({ own: c === own, selector: c.label, dx, dy });
  }
  const size = (m) => (m.own ? Infinity : Math.hypot(m.dx, m.dy));
  const worst = moved.sort((a, b) => size(b) - size(a))[0];
  return worst ? { selector: worst.selector, dx: worst.dx, dy: worst.dy } : null;
}
