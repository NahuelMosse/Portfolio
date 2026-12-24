// Runs in the page: what `responsive-classes.md` asks of the window class. Same-origin style sheets only.
() => {
  const vw = innerWidth; const vh = innerHeight;
  const shown = (el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  const label = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  const rectOf = (el) => el.getBoundingClientRect();
  const size = (el) => `${label(el)} ${Math.round(rectOf(el).width)}x${Math.round(rectOf(el).height)}`;
  // Inline links inside running text are exempt from the target size (WCAG 2.5.8).
  const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])')]
    .filter((el) => shown(el) && !(el.tagName === 'A' && getComputedStyle(el).display === 'inline'));
  const tapSmall = interactive.filter((el) => rectOf(el).width < 44 || rectOf(el).height < 44).map(size);
  const clickSmall = interactive.filter((el) => rectOf(el).width <= 24 || rectOf(el).height <= 24).map(size);
  // A card that is a button as a whole (a plan, a product) is not a control: past 64 px tall it is left out of the median.
  const heights = interactive.filter((el) => el.matches('button, [role=button], input[type=submit], input[type=button]')).map((el) => rectOf(el).height)
    .filter((h) => h <= 64).sort((a, b) => a - b);
  const medianButton = heights.length ? Math.round(heights[Math.floor(heights.length / 2)]) : null;

  const rules = [];
  const walk = (list) => { for (const r of list) { rules.push(r); if (r.cssRules) walk(r.cssRules); } };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch { /* cross-origin sheet */ } }
  const styled = rules.filter((r) => r.selectorText);
  const tailsOf = (sel, pseudo) => sel.split(',').map((part) => { const i = part.lastIndexOf(pseudo); return i < 0 ? null : part.slice(i + pseudo.length).trim(); }).filter((t) => t);
  const focusTails = new Set(styled.flatMap((r) => [':focus-within', ':focus-visible', ':focus'].flatMap((p) => tailsOf(r.selectorText, p))));
  const hoverOnly = [];
  for (const r of styled) {
    if (!r.selectorText.includes(':hover') || !(r.style.display || r.style.visibility || r.style.opacity)) continue;
    if (tailsOf(r.selectorText, ':hover').some((tail) => !focusTails.has(tail))) hoverOnly.push(r.selectorText);
  }
  const smallFields = [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea')]
    .filter((el) => shown(el) && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => `${label(el)} ${parseFloat(getComputedStyle(el).fontSize)}px`);
  const queries = rules.filter((r) => r.media).map((r) => r.media.mediaText);
  const minQ = queries.filter((q) => /min-width/.test(q)).length;
  const maxQ = queries.filter((q) => /max-width/.test(q)).length;

  const pinned = (el) => ['fixed', 'sticky'].includes(getComputedStyle(el).position);
  let covered = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (!pinned(el) || !shown(el)) continue;
    const r = rectOf(el);
    const share = (Math.max(0, Math.min(r.right, vw) - Math.max(0, r.left)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(0, r.top))) / (vw * vh);
    if (el.tagName === 'CANVAS' || el.querySelector('canvas') || share >= 0.9) continue;
    covered += Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
  }
  const primary = document.querySelector('[data-kit-cta]');
  let cta = null;
  if (primary) {
    let fixedBottom = false;
    for (let p = primary; p; p = p.parentElement) if (pinned(p) && rectOf(p).bottom >= vh - 4) fixedBottom = true;
    cta = { name: size(primary), topPct: Math.round((rectOf(primary).top / vh) * 100), bottomPct: Math.round((rectOf(primary).bottom / vh) * 100), pinned: fixedBottom };
  }
  const bottomBar = [...document.body.querySelectorAll('*')].some((el) => pinned(el) && shown(el) && rectOf(el).bottom >= vh - 4 && rectOf(el).width >= vw * 0.8 && el.querySelectorAll('a[href], button').length >= 3);
  const burger = interactive.find((el) => /burger|menu-toggle|nav-toggle|menu-btn|toggle-menu|menu-button|navbar-toggler/i.test(`${el.className} ${el.id}`)
    || (el.matches('button, [role=button]') && /^(menu|menú|open menu|toggle menu|navigation)$/i.test((el.getAttribute('aria-label') || '').trim()))
    || (el.matches('button, [role=button]') && el.hasAttribute('aria-expanded') && el.closest('header, nav') && !(el.textContent || '').trim()));
  return {
    width: vw, tapSmall, clickSmall, medianButton, hoverOnly, smallFields,
    overflow: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
    queries: { min: minQ, max: maxQ }, coveredPct: Math.min(100, Math.round((covered / (vw * vh)) * 100)), cta,
    nav: { bottomBar, hamburger: !!burger, hamburgerLabeled: !!burger && /menu|menú/i.test((burger.textContent || '').trim()) },
  };
}
