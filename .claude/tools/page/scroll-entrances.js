async () => {
  // Each heading below the first screen stands for its section: its closest block container.
  const sections = [...new Set([...document.querySelectorAll('h2, h3')]
    .map((h) => h.closest('section, article, li, div') ?? h)
    .filter((c) => c.getBoundingClientRect().top + scrollY > innerHeight))]
    .filter((c, _, all) => !all.some((o) => o !== c && o.contains(c)));
  const moved = new Set();
  const owner = (t) => sections.find((s) => s === t || s.contains(t));
  const mark = (e) => { const s = owner(e.target); if (s) moved.add(s); };
  document.addEventListener('animationstart', mark, true);
  document.addEventListener('transitionstart', mark, true);
  const mo = new MutationObserver((list) => { for (const m of list) { const s = owner(m.target); if (s && m.attributeName === 'style') moved.add(s); } });
  mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
  for (let y = 0; y < document.documentElement.scrollHeight; y += 160) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 90));
    for (const a of document.getAnimations()) { const s = a.effect?.target && owner(a.effect.target); if (s) moved.add(s); }
  }
  await new Promise((r) => setTimeout(r, 600));
  mo.disconnect();
  window.scrollTo(0, 0);
  return sections.slice(0, 30).map((s) => ({ section: (s.querySelector('h2, h3')?.textContent ?? s.tagName).trim().slice(0, 40), animated: moved.has(s) }));
}
