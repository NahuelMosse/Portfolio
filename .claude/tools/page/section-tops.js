() => [...document.querySelectorAll('section, [data-scene]')]
  .filter((s) => s.offsetHeight > 200 && !s.parentElement.closest('section, [data-scene]'))
  .map((s) => ({ top: Math.round(s.getBoundingClientRect().top + scrollY), label: (s.querySelector('h1, h2')?.innerText || '').trim().slice(0, 40) }))
