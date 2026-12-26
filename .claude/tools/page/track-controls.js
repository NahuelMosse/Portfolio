// Runs in the page before the click on control n: notes where the control and the ones around it are. The second call (`again`), just
// before the click, drops the ones that moved with nobody touching them (an entrance, a marquee).
// `near` is the group: a tablist, radiogroup, toolbar, group or fieldset, else the closest ancestor with another control. `beyond` is
// the block that holds the group and other controls, a screen tall at most: the button under the panel of some tabs.
([n, again]) => {
  const controls = 'a[href], button, summary, select, textarea, input:not([type=hidden]), [role=button], [role=tab], [role=radio], [role=switch], [onclick], [data-dc]';
  const groups = '[role=tablist], [role=radiogroup], [role=toolbar], [role=group], fieldset';
  // The layout box adds up offsets, so a transform (a hover lift, a carousel track) and a scroll do not change it; the viewport box is what the eye sees.
  const boxes = (e) => {
    const r = e.getBoundingClientRect();
    let x = 0; let y = 0;
    for (let p = e; p; p = p.offsetParent) { x += p.offsetLeft + (p === e ? 0 : p.clientLeft); y += p.offsetTop + (p === e ? 0 : p.clientTop); }
    return { layout: [x, x + e.offsetWidth, y, y + e.offsetHeight], view: [r.left, r.right, r.top, r.bottom] };
  };
  // A box that grows or shrinks around the pointer did not move: an axis moved by what both of its edges moved.
  const both = (a, b) => (Math.sign(a) === Math.sign(b) ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0);
  const shift = (from, to) => [both(to[0] - from[0], to[1] - from[1]), both(to[2] - from[2], to[3] - from[3])];
  const visible = (e) => {
    if (!e.isConnected || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    let [l, r, t, b] = boxes(e).view;
    if (r - l < 8 || b - t < 8) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflow === 'visible') continue;
      const c = p.getBoundingClientRect();
      l = Math.max(l, c.left); r = Math.min(r, c.right); t = Math.max(t, c.top); b = Math.min(b, c.bottom);
    }
    return r - l > 1 && b - t > 1;
  };
  if (again) {
    const T = window.__dcT;
    for (const c of T.tracked) {
      const now = boxes(c.e);
      c.still = shift(c.at.layout, now.layout).every((d) => Math.abs(d) < 1);
      c.at = now;
    }
    return;
  }
  const el = document.querySelector(`[data-dc="${n}"]`);
  const shown = (root) => [...root.querySelectorAll(controls)].filter((e) => e instanceof HTMLElement && visible(e));
  const all = shown(document.body).filter((e) => e === el || !(e.contains(el) || el.contains(e)));
  const holds = (box, but) => all.some((e) => e !== el && box.contains(e) && !but?.contains(e));
  const up = (from, but) => { let p = from; while (p && p !== document.body && !holds(p, but)) p = p.parentElement; return p ?? document.body; };
  const named = el.closest(groups);
  const near = named && holds(named) ? named : up(el.parentElement);
  const outer = near === document.body ? near : up(near.parentElement, near);
  const block = outer !== document.body && !outer.matches('main') && !outer.querySelector('section, main') && outer.offsetHeight <= innerHeight;
  const beyond = block ? outer : null;
  // What a hand moves is not expected to stay: a slider's thumb, a drag handle.
  const handle = (e) => e.matches('[role=slider], input[type=range], [draggable=true]') || /grab|resize|move/.test(getComputedStyle(e).cursor);
  const onScreen = ([l, r, t, b]) => r > 0 && l < innerWidth && b > 0 && t < innerHeight;
  const tracked = all.filter((e) => (e === el || near.contains(e) || beyond?.contains(e)) && !handle(e))
    .map((e) => ({ e, at: boxes(e), near: near.contains(e), label: window.__dcLabel(e), still: true }))
    .filter((c) => onScreen(c.at.view));
  const others = () => (beyond ? shown(beyond).filter((e) => !near.contains(e)) : []);
  const chooses = !el.hasAttribute('aria-expanded') && (el.matches('[role=tab], [role=radio], [aria-pressed], [aria-selected], input[type=radio]')
    || el.control?.type === 'radio' || Boolean(el.querySelector('input[type=radio]')));
  // A click that writes the markup again leaves another element in the place of each control: with as many controls on the page as
  // there were, the one at the same place of the document is the same control.
  const everyControl = () => [...document.querySelectorAll(controls.replace(', [data-dc]', ''))];
  const places = everyControl();
  const current = (e) => {
    if (e.isConnected) return e;
    const now = everyControl();
    const twin = now.length === places.length ? now[places.indexOf(e)] : null;
    return twin?.tagName === e.tagName ? twin : e;
  };
  window.__dcT = { n, el, current, tracked, others, before: others(), chooses, boxes, shift, visible, path: location.pathname, lang: document.documentElement.lang };
}
