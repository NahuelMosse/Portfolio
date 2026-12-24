// The first same-origin page the site links to (header and nav first), never an anchor, a login or the page itself.
() => {
  const here = location.pathname.replace(/\/$/, '');
  const ok = (a) => { try { const u = new URL(a.href); return u.origin === location.origin && u.pathname.replace(/\/$/, '') !== here && !/log[-_]?in|sign[-_]?(in|up)|auth/i.test(u.pathname); } catch { return false; } };
  const links = [...document.querySelectorAll('header a[href], nav a[href]'), ...document.querySelectorAll('a[href]')];
  return links.find(ok)?.href ?? null;
}
