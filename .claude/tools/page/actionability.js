// Runs in the page: resolves a locator (css, text, role and nth parts chained, as Playwright's `>>` does) and waits until its
// first match is ready for the action: attached, visible, stable, enabled, editable or receiving events at its center.
// Argument: { parts, mode, need, then, timeout, value }.
//   parts: [{ css } | { text } | { role, name, exact, includeHidden } | { nth }], already parsed by the caller.
//   mode `count`: how many elements the parts match, no waiting. mode `element`: the first match, or null, no waiting.
//   mode `wait`: polls until the first match passes every check in `need`, for at most `timeout` ms; then does `then`
//   (`focus`, `fill` with `value`, `select` with `value`, `scroll`). Answers { ok, x, y, kind } on success,
//   { timeout, why } when it never became ready, { error } when the element cannot take the action at all.
async (o) => {
  const { parts, mode, need = [], then = '', timeout = 5000, value = '' } = o;
  const norm = (s) => s.replace(/​/g, '').trim().replace(/\s+/g, ' ');
  const allIn = (root) => {
    const out = [];
    const walk = (r) => { for (const e of r.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
    walk(root);
    return out;
  };
  const queryCss = (root, css) => {
    const out = [];
    const walk = (r) => { out.push(...r.querySelectorAll(css)); for (const e of r.querySelectorAll('*')) if (e.shadowRoot) walk(e.shadowRoot); };
    walk(root);
    return out;
  };

  // text engine
  const skipText = (e) => ['SCRIPT', 'NOSCRIPT', 'STYLE'].includes(e.nodeName) || (document.head && document.head.contains(e));
  const textCache = new Map();
  const textOf = (node) => {
    if (textCache.has(node)) return textCache.get(node);
    let full = '';
    const immediate = [];
    if (node.nodeName === 'INPUT' && ['submit', 'button'].includes(node.type)) { full = node.value; immediate.push(node.value); }
    else {
      let cur = '';
      for (let c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { full += c.nodeValue; cur += c.nodeValue; }
        else if (c.nodeType === 1) { if (cur) immediate.push(cur); cur = ''; if (!skipText(c)) full += textOf(c).full; }
      }
      if (cur) immediate.push(cur);
      if (node.shadowRoot) full += textOf(node.shadowRoot).full;
    }
    const r = { full, immediate };
    textCache.set(node, r);
    return r;
  };
  const unescapeText = (s) => s.replace(/\\(.)/g, '$1');
  const textMatcher = (body) => {
    const slash = body.lastIndexOf('/');
    if (body[0] === '/' && slash > 0) { const re = new RegExp(body.slice(1, slash), body.slice(slash + 1)); return { kind: 'lax', test: (t) => re.test(t.full) }; }
    const quoted = body.length > 1 && (body[0] === '"' || body[0] === "'") && body[body.length - 1] === body[0];
    const text = norm(quoted ? unescapeText(body.slice(1, -1)) : body);
    if (quoted) return { kind: 'strict', test: (t) => (!text && !t.immediate.length) || t.immediate.some((s) => norm(s) === text) };
    const lower = text.toLowerCase();
    return { kind: 'lax', test: (t) => norm(t.full).toLowerCase().includes(lower) };
  };
  const textMatches = (root, body) => {
    const { kind, test } = textMatcher(body);
    const out = [];
    let missed = null;
    const consider = (e) => {
      if (kind === 'lax' && missed && missed.contains(e)) return;
      if (skipText(e) || !test(textOf(e))) { missed = e; return; }
      const child = [...e.children].some((c) => test(textOf(c))) || (e.shadowRoot && test(textOf(e.shadowRoot)));
      if (!child || kind === 'strict') out.push(e);
    };
    if (root.nodeType === 1) consider(root);
    for (const e of allIn(root)) consider(e);
    return out;
  };

  // role engine
  const INPUT_ROLES = { button: 'button', image: 'button', reset: 'button', submit: 'button', checkbox: 'checkbox', radio: 'radio', range: 'slider', number: 'spinbutton', search: 'searchbox', hidden: null };
  const TAG_ROLES = { A: 'link', AREA: 'link', ARTICLE: 'article', ASIDE: 'complementary', BUTTON: 'button', DATALIST: 'listbox', DIALOG: 'dialog', FIELDSET: 'group', FIGURE: 'figure', FORM: 'form', H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading', HR: 'separator', LI: 'listitem', MAIN: 'main', NAV: 'navigation', OL: 'list', UL: 'list', OPTION: 'option', OUTPUT: 'status', PROGRESS: 'progressbar', TABLE: 'table', TBODY: 'rowgroup', THEAD: 'rowgroup', TFOOT: 'rowgroup', TD: 'cell', TH: 'columnheader', TR: 'row', TEXTAREA: 'textbox' };
  const roleOf = (e) => {
    const explicit = (e.getAttribute('role') || '').trim().split(/\s+/)[0];
    if (explicit) return explicit;
    const tag = e.nodeName;
    if ((tag === 'A' || tag === 'AREA') && !e.hasAttribute('href')) return null;
    if (tag === 'INPUT') {
      const type = (e.getAttribute('type') || 'text').toLowerCase();
      if (type in INPUT_ROLES) return INPUT_ROLES[type];
      return e.hasAttribute('list') ? 'combobox' : 'textbox';
    }
    if (tag === 'SELECT') return e.multiple || e.size > 1 ? 'listbox' : 'combobox';
    if (tag === 'IMG') return e.getAttribute('alt') === '' ? 'presentation' : 'img';
    if (tag === 'SECTION') return e.hasAttribute('aria-label') || e.hasAttribute('aria-labelledby') ? 'region' : null;
    if (tag === 'HEADER' || tag === 'FOOTER') return e.closest('article, aside, main, nav, section') ? null : (tag === 'HEADER' ? 'banner' : 'contentinfo');
    return TAG_ROLES[tag] ?? null;
  };
  const hiddenForAria = (e) => {
    for (let n = e; n; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true' || getComputedStyle(n).display === 'none') return true;
    return ['hidden', 'collapse'].includes(getComputedStyle(e).visibility);
  };
  const FROM_CONTENT = new Set(['button', 'cell', 'checkbox', 'columnheader', 'gridcell', 'heading', 'link', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'row', 'rowheader', 'switch', 'tab', 'tooltip', 'treeitem']);
  const pseudo = (e, p) => { const c = getComputedStyle(e, p).content; return c && c !== 'none' && c !== 'normal' ? c.replace(/^["']|["']$/g, '') : ''; };
  const referenced = (e) => (e.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map((id) => e.ownerDocument.getElementById(id)).filter(Boolean);
  const nameOf = (e, hidden, labelled) => {
    if (!labelled) {
      const refs = referenced(e);
      if (refs.length) return refs.map((r) => (norm(nameOf(r, true, true)) ? nameOf(r, true, true) : contentOf(r, true))).join(' ');
    }
    const label = (e.getAttribute('aria-label') || '').trim();
    if (label) return label;
    const tag = e.nodeName;
    const type = (e.getAttribute('type') || '').toLowerCase();
    if (tag === 'INPUT' && ['button', 'submit', 'reset'].includes(type)) return e.value || (type === 'submit' ? 'Submit' : type === 'reset' ? 'Reset' : '');
    if (tag === 'INPUT' && type === 'image') return e.getAttribute('alt') || e.getAttribute('value') || 'Submit';
    if (tag === 'IMG' || tag === 'AREA') { const alt = e.getAttribute('alt'); if (alt) return alt; }
    if (['INPUT', 'TEXTAREA', 'SELECT', 'METER', 'PROGRESS', 'OUTPUT'].includes(tag) && e.labels?.length) {
      const text = [...e.labels].map((l) => contentOf(l, hidden)).join(' ');
      if (norm(text)) return text;
    }
    if (tag === 'FIELDSET') { const l = e.querySelector(':scope > legend'); if (l) return contentOf(l, hidden); }
    if (tag === 'TABLE') { const c = e.querySelector(':scope > caption'); if (c) return contentOf(c, hidden); }
    if (tag === 'FIGURE') { const c = e.querySelector(':scope > figcaption'); if (c) return contentOf(c, hidden); }
    if (FROM_CONTENT.has(roleOf(e) ?? '')) { const text = contentOf(e, hidden); if (norm(text)) return text; }
    const title = e.getAttribute('title');
    if (title) return title;
    return e.getAttribute('placeholder') || '';
  };
  const contentOf = (e, hidden) => {
    let out = pseudo(e, '::before');
    for (let c = e.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) out += c.nodeValue;
      else if (c.nodeType === 1 && (hidden || !hiddenForAria(c))) {
        const inner = c.hasAttribute('aria-label') || c.nodeName === 'IMG' ? nameOf(c, hidden, true) : contentOf(c, hidden);
        out += getComputedStyle(c).display !== 'inline' || c.nodeName === 'BR' ? ` ${inner} ` : inner;
      }
    }
    return out + pseudo(e, '::after');
  };
  const roleMatches = (root, p) => allIn(root).filter((e) => {
    if (roleOf(e) !== p.role) return false;
    if (!p.includeHidden && hiddenForAria(e)) return false;
    if (p.name === null || p.name === undefined) return true;
    const name = norm(nameOf(e, !!p.includeHidden, false));
    return p.exact ? name === norm(p.name) : name.toLowerCase().includes(norm(p.name).toLowerCase());
  });

  const resolve = () => {
    // The text cache lives for one resolution: a wait polls a page whose text changes.
    textCache.clear();
    let set = [document];
    for (const p of parts) {
      if ('nth' in p) { const e = p.nth < 0 ? set[set.length + p.nth] : set[p.nth]; set = e ? [e] : []; continue; }
      const next = new Set();
      for (const root of set) {
        const found = 'css' in p ? queryCss(root, p.css) : 'text' in p ? textMatches(root, p.text) : roleMatches(root, p);
        for (const e of found) next.add(e);
      }
      set = [...next];
    }
    return set.filter((e) => e !== document);
  };
  if (mode === 'count') return resolve().length;
  if (mode === 'element') return resolve()[0] ?? null;

  // actionability
  const frame = () => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isVisible = (e) => {
    const target = e.nodeName === 'OPTION' || e.nodeName === 'OPTGROUP' ? e.closest('select') ?? e : e;
    const st = getComputedStyle(target);
    if (st.visibility !== 'visible') return false;
    if (st.display === 'contents') return [...target.childNodes].some((c) => (c.nodeType === 3 ? norm(c.nodeValue) !== '' : c.nodeType === 1 && isVisible(c)));
    const r = target.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const disabledNative = (e) => {
    if (!['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'OPTGROUP'].includes(e.nodeName)) return false;
    if (e.disabled) return true;
    if (e.nodeName === 'OPTION' && e.parentElement?.closest('optgroup')?.disabled) return true;
    const fieldset = e.closest('fieldset[disabled]');
    return !!fieldset && !(fieldset.querySelector(':scope > legend')?.contains(e));
  };
  const isEnabled = (e) => !disabledNative(e) && !e.closest('[aria-disabled=true]');
  const rectKey = (e) => { const r = e.getBoundingClientRect(); return `${r.x},${r.y},${r.width},${r.height}`; };
  const isStable = async (e) => { const a = rectKey(e); await frame(); return a === rectKey(e); };
  const deepAt = (x, y) => {
    let hit = document.elementFromPoint(x, y);
    while (hit?.shadowRoot) { const inner = hit.shadowRoot.elementFromPoint(x, y); if (!inner || inner === hit) break; hit = inner; }
    return hit;
  };
  const pointOf = (e) => {
    e.scrollIntoViewIfNeeded?.(true);
    const r = e.getBoundingClientRect();
    const left = Math.max(r.left, 0);
    const top = Math.max(r.top, 0);
    const right = Math.min(r.right, innerWidth);
    const bottom = Math.min(r.bottom, innerHeight);
    return right > left && bottom > top ? { x: (left + right) / 2, y: (top + bottom) / 2 } : null;
  };
  const TEXT_TYPES_VALUE = new Set(['color', 'date', 'time', 'datetime-local', 'month', 'range', 'week']);
  const NO_FILL = new Set(['button', 'checkbox', 'file', 'hidden', 'image', 'radio', 'reset', 'submit']);
  const fillKind = (e) => {
    if (e.nodeName === 'INPUT') {
      const type = (e.getAttribute('type') || 'text').toLowerCase();
      if (NO_FILL.has(type)) return { error: `Input of type "${type}" cannot be filled` };
      return { kind: TEXT_TYPES_VALUE.has(type) ? 'value' : 'text', type };
    }
    if (e.nodeName === 'TEXTAREA') return { kind: 'text' };
    if (e.isContentEditable) return { kind: 'text' };
    return { error: 'Error: Element is not an <input>, <textarea>, <select> or [contenteditable] and does not have a role allowing [aria-readonly]' };
  };
  const editable = (e) => !e.readOnly && e.getAttribute('aria-readonly') !== 'true';
  const fire = (e, type) => e.dispatchEvent(new Event(type, { bubbles: true, composed: true }));

  const attempt = async (found) => {
    let e = found;
    if (then === 'fill' && e.nodeName === 'LABEL' && e.control) e = e.control;
    if (need.includes('visible') && !isVisible(e)) return { why: 'not visible' };
    if (need.includes('stable') && !(await isStable(e))) return { why: 'not stable' };
    if (need.includes('enabled') && !isEnabled(e)) return { why: 'not enabled' };
    if (then === 'fill') {
      const k = fillKind(e);
      if (k.error) return { error: k.error };
      if (need.includes('editable') && !editable(e)) return { why: 'not editable' };
      if (k.kind === 'value') {
        e.focus();
        e.value = value;
        if (value !== '' && e.value !== value) return { error: `Malformed value` };
        fire(e, 'input');
        fire(e, 'change');
        return { ok: true, kind: 'done' };
      }
      if (k.type === 'number' && value !== '' && Number.isNaN(Number(value))) return { error: 'Cannot type text into input[type=number]' };
      e.focus();
      if (e.select) e.select();
      else { const range = document.createRange(); range.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
      return { ok: true, kind: 'text' };
    }
    if (then === 'select') {
      if (e.nodeName !== 'SELECT') return { error: 'Error: Element is not a <select> element' };
      const index = [...e.options].findIndex((opt) => opt.value === value || opt.label === value);
      if (index < 0) return { why: 'option not found' };
      for (const [i, opt] of [...e.options].entries()) opt.selected = i === index || (e.multiple && opt.selected);
      fire(e, 'input');
      fire(e, 'change');
      return { ok: true, kind: 'done' };
    }
    if (need.includes('hit')) {
      const point = pointOf(e);
      const hit = point && deepAt(point.x, point.y);
      if (!hit || !(hit === e || e.contains(hit) || (hit.getRootNode() instanceof ShadowRoot && e.contains(hit.getRootNode().host)))) return { why: 'does not receive events' };
      return { ok: true, ...point };
    }
    if (then === 'focus') e.focus();
    if (then === 'scroll') e.scrollIntoView({ block: 'start' });
    return { ok: true, kind: 'done' };
  };

  const deadline = Date.now() + timeout;
  const delays = [0, 20, 50, 100, 100, 500];
  let last = 'not attached';
  for (let n = 0; ; n++) {
    const found = resolve()[0];
    if (found) {
      const r = await attempt(found);
      if (r.ok || r.error) return r;
      last = r.why;
    } else last = 'not attached';
    if (Date.now() >= deadline) return { timeout: true, why: last };
    await sleep(delays[Math.min(n, delays.length - 1)]);
  }
}
