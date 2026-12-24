// Runs in the page: whether the page declares a grain or noise layer. The typography comes from `collectTextBoxes` (design-checks.mjs).
() => ({
  grain: !!document.querySelector('.grain, [class*="grain"], [class*="noise"]')
    || !!document.querySelector('feTurbulence')
    || [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => /feTurbulence|url\([^)]*noise/i.test(r.cssText)); } catch { return false; } })
    || [...document.querySelectorAll('[style]')].some((e) => /url\([^)]*noise/i.test(e.getAttribute('style'))),
})
