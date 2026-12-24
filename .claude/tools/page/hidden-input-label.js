(n) => (n.matches('input') && getComputedStyle(n).opacity === '0' ? n.closest('label') ?? n : n)
