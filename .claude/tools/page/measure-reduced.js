// Runs in the page with prefers-reduced-motion emulated: the large or continuous movement still running: CSS or WAAPI
// animations that loop forever or last over 1 s and change transform or position. Short hover and focus transitions and
// opacity or color changes are allowed.
() => {
  const MOVES = /^(transform|translate|rotate|scale|offsetDistance|offsetPath|top|left|right|bottom|inset|margin.*|insetBlock.*|insetInline.*)$/;
  const big = document.getAnimations().filter((a) => {
    if (a.playState !== 'running' || !a.effect?.getKeyframes) return false;
    const t = a.effect.getComputedTiming();
    if (!(t.iterations === Infinity || t.duration > 1000)) return false;
    return a.effect.getKeyframes().some((k) => Object.keys(k).some((p) => MOVES.test(p))) || a.transitionProperty === 'transform';
  });
  const label = (a) => `${a.animationName ?? a.transitionProperty ?? 'unnamed'}${a.effect.target?.id ? `#${a.effect.target.id}` : ''}`;
  return { moving: big.length, items: [...new Set(big.map(label))].slice(0, 5) };
}
