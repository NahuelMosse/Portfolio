() => ({
  viewport: innerHeight,
  short: [...document.querySelectorAll('section, [data-scene]')]
    .filter((s) => !s.parentElement.closest('section, [data-scene]') && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0 && s.offsetHeight < innerHeight * 0.9)
    .map((s) => `"${(s.querySelector('h1, h2')?.innerText || s.tagName.toLowerCase()).trim().slice(0, 40)}" is ${s.offsetHeight} px`),
})
