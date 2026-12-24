(n, i) => {
  const text = (n.getAttribute('aria-label') || n.textContent || n.getAttribute('placeholder') || n.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 32);
  return `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${text ? ` “${text}”` : ''} [${i}]`;
}
