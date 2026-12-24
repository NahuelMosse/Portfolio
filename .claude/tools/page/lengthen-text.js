// Runs in the page: lengthens the text nodes inside the roots.
({ selectors, factor, source }) => {
  const make = new Function(`return ${source}`)();
  const roots = selectors.length ? selectors.flatMap((s) => [...document.querySelectorAll(s)]) : [document.body];
  for (const root of roots) {
    // The first text inside each element, as one piece of the source holds it (a whole textContent glues siblings together).
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
      const first = w.nextNode();
      if (first) el.dataset.kitText ??= first.textContent.replace(/\s+/g, ' ').trim().slice(0, 30);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement && /^(SCRIPT|STYLE)$/.test(n.parentElement.tagName)) continue;
      if (n.textContent.trim()) n.textContent = make(n.textContent, factor);
    }
  }
}
