// Runs in the page: picks the primary CTA and tags it `data-kit-cta` for `measureResponsive` and `collectPalette`. Out: cookie and consent
// banners, language selectors, age gates, cards and menu links. In: a control, the first viewport before the rest; the primary is chosen by role:
// the filled control (opaque background that differs from its surroundings) with the highest contrast against it, the largest area breaking a tie.
// Words that say buy, subscribe, try, start, shop, add or order (en/es) or a price only break ties between controls of the same role.
// `override` is a CSS selector (`--cta`). Returns { text, selector, reason } or { none: true, reason }.
(override) => {
  document.querySelectorAll('[data-kit-cta]').forEach((e) => e.removeAttribute('data-kit-cta'));
  const vw = innerWidth; const vh = innerHeight;
  const shown = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05; };
  const textOf = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 3; e = e.parentElement) parts.unshift(`${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.classList.length ? `.${[...e.classList].slice(0, 2).join('.')}` : ''}`);
    return parts.join(' > ');
  };
  const done = (el, reason) => { el.setAttribute('data-kit-cta', ''); return { text: textOf(el).slice(0, 60), selector: path(el), reason }; };
  if (override) {
    let el = null;
    try { el = document.querySelector(override); } catch { /* bad selector */ }
    return el ? done(el, `override ${override}`) : { none: true, reason: `override ${override} matches nothing` };
  }
  const WORDS = /\b(buy|subscribe|try|start|shop|add to|order|get (it|yours|started)|checkout|book|reserve|comprar|compr[aá]|suscrib\w*|probar|prueb\w*|empez\w*|comenz\w*|pedir|ped[ií]\w*|agregar|a[ñn]adir|reserv\w*|tienda)\b/i;
  const PRICE = /[$€£]\s?\d|\d\s?(€|usd|eur|ars|£)\b/i;
  const COOKIE = '[id*=cookie i], [class*=cookie i], [id*=consent i], [class*=consent i], [id*=gdpr i], [class*=gdpr i], [id*=onetrust], [class*=onetrust], [class*=cc-window], [class*=cmp-], [id*=cmp-], [aria-label*=cookie i], [aria-label*=consent i]';
  const COOKIE_TEXT = /\b(accept( all)?|reject( all)?|decline|allow all|manage (cookies|preferences)|cookie settings|aceptar( todas)?|rechazar|configurar cookies)\b/i;
  const LANG = '[class*=lang i], [id*=lang i], [class*=locale i], [id*=locale i], [class*=country i], [class*=currency i], [aria-label*=language i], [aria-label*=idioma i], a[hreflang]';
  const LANG_TEXT = /^(en|es|fr|de|it|pt|nl|ja|zh|ru|ko|english|espa[nñ]ol|fran[cç]ais|deutsch|italiano|portugu[eê]s)$/i;
  const AGE = /(^|[-_\s])(age[-_]?(gate|verif\w*|check|wall)|agegate|over-?18|adult)([-_\s]|$)/i;
  const AGE_TEXT = /\b(i am|i'm|soy) (over|older|mayor|of legal)|over 18|mayor de 18|legal age|enter (the )?site|yes,? i am/i;
  const reject = (el) => {
    const t = textOf(el);
    if (el.closest(COOKIE) || (COOKIE_TEXT.test(t) && [...(function* () { for (let e = el; e; e = e.parentElement) yield e; })()].some((e) => ['fixed', 'sticky'].includes(getComputedStyle(e).position)))) return 'cookie';
    if (el.closest(LANG) || LANG_TEXT.test(t)) return 'language';
    if ([...(function* () { for (let e = el; e && e !== document.body; e = e.parentElement) yield e; })()].some((e) => AGE.test(`${e.id} ${e.className}`)) || AGE_TEXT.test(t)) return 'age gate';
    const r = el.getBoundingClientRect();
    if (r.width * r.height > vw * vh * 0.25 || (r.height > 120 && el.querySelector('img, picture, h1, h2, h3, h4, p'))) return 'card';
    return null;
  };
  const buttonLike = (el) => el.matches('button, [role=button], input[type=submit], input[type=button], [type=submit], .btn, .cta, [data-cta]') || /(^|[-_\s])(btn|button|cta|primary)([-_\s]|$)/i.test(el.className);
  // Contrast of the control's own background against the nearest opaque ancestor background; 0 when it has no fill of its own.
  const rgb = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const filledContrast = (el) => {
    const bg = rgb(getComputedStyle(el).backgroundColor);
    if (!bg || bg.a < 0.9) return 0;
    let under = { r: 255, g: 255, b: 255, a: 1 };
    for (let e = el.parentElement; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a >= 0.9) { under = c; break; } }
    const [a, b] = [lum(bg), lum(under)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    return ratio >= 1.2 ? ratio : 0;
  };
  const list = [];
  for (const el of document.querySelectorAll('a[href], button, [role=button], input[type=submit], [data-cta]')) {
    if (!shown(el) || el.disabled) continue;
    const r = el.getBoundingClientRect();
    const inView = r.top < vh && r.bottom > 0 && r.left < vw && r.right > 0;
    if (reject(el)) continue;
    const t = textOf(el);
    const words = WORDS.test(t) || PRICE.test(t);
    if (el.closest('nav, header, [role=navigation], [role=menubar]') && !words) continue;
    const filled = filledContrast(el);
    const tier = filled > 0 ? 3 : buttonLike(el) ? 1 : words ? 1 : 0;
    if (!tier) continue;
    list.push({ el, tier, filled, words, inView, area: r.width * r.height, why: filled > 0 ? 'filled control' : words ? (PRICE.test(t) ? 'price' : 'buy/start words') : 'button-like' });
  }
  list.sort((x, y) => y.inView - x.inView || y.tier - x.tier || y.filled - x.filled || y.words - x.words || y.area - x.area);
  return list.length ? done(list[0].el, `${list[0].why}${list[0].inView ? ', first viewport' : ', below the first viewport'}, largest`) : { none: true, reason: 'no candidate' };
}
