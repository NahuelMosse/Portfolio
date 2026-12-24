(n) => {
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName) && getComputedStyle(n).opacity !== '0') return 'input';
  const role = n.getAttribute('role');
  if ((!role && !/^(A|BUTTON|SUMMARY)$/.test(n.tagName)) || /^(region|group|table|figure|img|document|tabpanel|list|article)$/.test(role ?? '')) return 'focus-only';
  const cs = getComputedStyle(n);
  if (cs.opacity === '0' || n.getBoundingClientRect().bottom <= 0 || n.getBoundingClientRect().top >= innerHeight + scrollY + 2000) return 'focus-only';
  return role ?? n.tagName.toLowerCase();
}
