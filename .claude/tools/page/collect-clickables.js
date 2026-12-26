// Runs in the page: tags every control with data-dc and says what can be told without a click.
() => {
  document.querySelectorAll('[data-dc]').forEach((e) => e.removeAttribute('data-dc'));
  const shown = (el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  // A control a person cannot reach after load: pointer-events none (own or inherited), an ancestor at opacity 0, or a fixed layer
  // parked outside the viewport (a transition curtain, a closed drawer).
  const unreachable = (el) => {
    if (getComputedStyle(el).pointerEvents === 'none') return true;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (parseFloat(cs.opacity) < 0.05) return true;
      if (cs.position === 'fixed') {
        const r = e.getBoundingClientRect();
        if (r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) return true;
      }
    }
    return false;
  };
  const label = window.__dcLabel = (el) => {
    const path = [];
    for (let e = el; e && e !== document.body && path.length < 3; e = e.parentElement) {
      path.unshift(`${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.classList.length ? `.${[...e.classList].slice(0, 2).join('.')}` : ''}`);
    }
    return `${path.join(' > ')} "${(el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  };
  const set = new Set(document.querySelectorAll('a, button, [role=button], [onclick]'));
  for (const el of document.body.querySelectorAll('*')) {
    if (getComputedStyle(el).cursor === 'pointer' && el.parentElement && getComputedStyle(el.parentElement).cursor !== 'pointer') set.add(el);
  }
  // What a person chooses or opens natively: clicked to see what moves, never judged dead. Last, so the limit of the sweep cuts these first.
  const pointed = new Set(set);
  for (const el of document.querySelectorAll('input[type=radio], summary, [role=tab], [role=radio]')) if (el.getBoundingClientRect().width >= 8) set.add(el);
  const out = [];
  let i = 0;
  for (const el of set) {
    if (!shown(el) || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[inert]') || unreachable(el)) continue;
    const item = { i, selector: label(el), native: el.matches('a[href], button, [role=button], [onclick]'), verdict: 'click', reason: '' };
    if (el.matches('input[type=radio], summary') || !pointed.has(el)) item.verdict = 'choose';
    // A form control the browser opens or edits by itself (a select's list, a date picker) moves nothing in a headless DOM.
    else if (el.matches('select, input:not([type=button], [type=submit], [type=reset], [type=image]), textarea, option')) item.verdict = 'ok';
    else if (el.tagName === 'A' && el.hasAttribute('href')) {
      const href = el.getAttribute('href').trim();
      const id = href.slice(1);
      let target = null;
      try { target = id ? document.getElementById(decodeURIComponent(id)) || document.getElementsByName(decodeURIComponent(id))[0] : null; } catch { /* bad escape */ }
      if (href === '' || href === '#') { item.verdict = 'dead'; item.reason = 'href="#"'; }
      else if (href.startsWith('#')) { item.verdict = target ? 'ok' : 'dead'; item.reason = target ? '' : `anchor to a missing id (${href})`; }
      else if (!/^javascript:/i.test(href)) item.verdict = 'ok';
    }
    el.setAttribute('data-dc', String(i));
    out.push(item); i++;
  }
  return out;
}
