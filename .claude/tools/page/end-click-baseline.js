// Runs in the page: closes the baseline window and notes what moved by itself in it.
() => {
  const S = window.__dcS;
  S.phase = 'live';
  const now = S.vars();
  for (const k of new Set([...Object.keys(S.vars0), ...Object.keys(now)])) if (S.vars0[k] !== now[k]) S.baseVars.add(k);
  S.baseScroll = Math.abs(scrollY - S.y0) > 2 || Math.abs(scrollX - S.x0) > 2;
  const cur = document.getAnimations();
  S.baseAnims = cur.some((a) => !S.anims0.has(a));
  S.anims0 = new Set(cur); S.vars0 = now; S.y0 = scrollY; S.x0 = scrollX;
  S.own = window.__dcOwn(document.querySelector(`[data-dc="${S.n}"]`));
}
