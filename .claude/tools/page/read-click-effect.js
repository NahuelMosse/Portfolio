// Runs in the page: true once the click moved something the baseline did not: a mutation on a node and attribute that was quiet,
// a clipboard write, a custom property on html/body, a new animation, focus on another control or a scroll.
(n) => {
  const S = window.__dcS;
  const el = document.querySelector(`[data-dc="${n}"]`);
  if (!el || window.__dcOwn(el) !== S.own) return true;
  const a = document.activeElement;
  if (a && a !== document.body && el && !(a === el || el.contains(a) || a.contains(el))) return true;
  if (!S.baseScroll && (Math.abs(scrollY - S.y0) > 2 || Math.abs(scrollX - S.x0) > 2)) return true;
  if (S.fresh > 0 || S.clip > 0) return true;
  const now = S.vars();
  for (const k of new Set([...Object.keys(S.vars0), ...Object.keys(now)])) if (!S.baseVars.has(k) && S.vars0[k] !== now[k]) return true;
  return !S.baseAnims && document.getAnimations().some((x) => !S.anims0.has(x));
}
