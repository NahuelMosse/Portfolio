// Runs in the page.
() => {
  const el = document.activeElement;
  const aria = {};
  if (el && el !== document.body) for (const a of el.attributes) if (a.name.startsWith('aria-')) aria[a.name] = a.value;
  // The browser decides when a ring is due (`:focus-visible`); then an outline or a box-shadow has to draw it.
  const cs = el && el !== document.body ? getComputedStyle(el) : null;
  const visible = cs ? el.matches(':focus-visible') : false;
  const drawn = (p) => !['none', 'normal'].includes(getComputedStyle(el, p).content);
  const ring = cs ? (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' || drawn('::before') || drawn('::after') : false;
  const focus = el && el !== document.body
    ? { tag: el.tagName.toLowerCase(), id: el.id, role: el.getAttribute('role'), name: (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().slice(0, 60), aria, ringDue: visible, ring }
    : null;
  const announcements = [...document.querySelectorAll('[role=status],[role=alert]')]
    .map((e) => ({ role: e.getAttribute('role'), text: e.textContent.trim() })).filter((a) => a.text);
  const animations = document.getAnimations().filter((a) => a.playState === 'running')
    .map((a) => ({ name: a.animationName ?? a.transitionProperty ?? 'unnamed', type: a.constructor.name }));
  const doc = document.documentElement;
  const label = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}`;
  // `aria-busy=""` or "false" on a control the page keeps busy is read as not busy.
  const busyNotTrue = [...document.querySelectorAll('[aria-busy]')].filter((e) => e.getAttribute('aria-busy') !== 'true' && e.getAttribute('aria-busy') !== 'false').map(label);
  // A spinner inside a busy control that takes no box is never seen.
  const hiddenSpinners = [...document.querySelectorAll('[aria-busy=true], [aria-disabled=true], button:disabled')]
    .flatMap((c) => [...c.querySelectorAll('svg, [role=progressbar], [class*=spin], [class*=loader]')])
    .filter((s) => { const r = s.getBoundingClientRect(); return r.width === 0 || r.height === 0 || getComputedStyle(s).visibility === 'hidden'; })
    .map(label);
  // A spinner shown in a button that is neither busy nor disabled says "working" while nothing is. One held at opacity 0 by
  // itself or an ancestor (a `.btn__state` that fades in when busy) is not shown.
  const transparent = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return true; return false; };
  const idleSpinners = [...document.querySelectorAll('button')]
    .filter((b) => b.getAttribute('aria-busy') !== 'true' && !b.disabled && b.getAttribute('aria-disabled') !== 'true')
    .flatMap((b) => [...b.querySelectorAll('[role=progressbar], [class*=spin], [class*=loader]')])
    .filter((s) => { const r = s.getBoundingClientRect(); const st = getComputedStyle(s); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && !transparent(s); })
    .map(label);
  const submits = document.querySelectorAll('form, button[type=submit], input[type=submit]').length;
  return { activeElement: focus, announcements, submits, scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, animations, lang: doc.getAttribute('lang') || '', text: (document.body?.innerText ?? '').slice(0, 600), busyNotTrue, hiddenSpinners, idleSpinners };
}
