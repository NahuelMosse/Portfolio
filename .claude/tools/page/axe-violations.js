async () => {
  const result = await window.axe.run();
  const firstText = (el) => document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 3) }).nextNode()?.textContent;
  const named = (target) => {
    const e = target.length === 1 && typeof target[0] === 'string' ? document.querySelector(target[0]) : null;
    if (!e) return target.join(' ');
    let t = e.getAttribute('aria-label') || firstText(e) || e.value || e.getAttribute('alt') || '';
    for (let up = e.parentElement, i = 0; !t.trim() && up && i < 4; up = up.parentElement, i++) t = up.getAttribute('aria-label') || firstText(up) || '';
    const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter((c) => c && !/[:[\]/!]/.test(c)).slice(0, 6) : [];
    const head = `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${cls.map((c) => `.${c}`).join('')}`;
    t = String(t).replace(/\s+/g, ' ').trim().slice(0, 24);
    return t ? `${head} “${t}”` : head;
  };
  return result.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 20).map((n) => named(n.target)), count: v.nodes.length }));
}
