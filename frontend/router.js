/* Naršyklės keliai atitinka Flask REST hierarchiją; /api prefiksas tik HTTP užklausoms. */
const Router = (() => {
  const enc = encodeURIComponent;
  function collection(kind, context = {}) {
    if (kind === 'users' || kind === 'dashboard') return '/' + kind;
    const user = '/users/' + enc(context.username);
    if (kind === 'servers') return user + '/servers';
    const server = user + '/servers/' + enc(context.ip);
    if (kind === 'apps') return server + '/apps';
    if (kind === 'resources') return server + '/apps/' + enc(context.appId) + '/resources';
    throw new Error('Nežinomas maršrutas');
  }
  function path(route) {
    if (route.kind === 'profile') return '/users/' + enc(route.username);
    const base = collection(route.kind, route);
    return route.item == null ? base : base + '/' + enc(route.item);
  }
  function parse(pathname) {
    try {
      if (pathname === '/') return {kind:'home'};
      if (pathname === '/dashboard' || pathname === '/dashboard/') return {kind:'dashboard'};
      const parts = pathname.replace(/\/$/, '').slice(1).split('/').map(decodeURIComponent);
      if (parts[0] !== 'users' || parts.some(p => !p || p.includes('/') || p === '.' || p === '..')) return null;
      if (parts.length === 1) return {kind:'users'};
      const username = parts[1];
      if (parts.length === 2) return {kind:'users', username, item:username};
      if (parts[2] !== 'servers') return null;
      if (parts.length === 3) return {kind:'servers', username};
      const ip = parts[3];
      if (parts.length === 4) return {kind:'servers', username, ip, item:ip};
      if (parts[4] !== 'apps') return null;
      if (parts.length === 5) return {kind:'apps', username, ip};
      const appId = parts[5];
      if (!/^\d+$/.test(appId)) return null;
      if (parts.length === 6) return {kind:'apps', username, ip, appId, item:appId};
      if (parts[6] !== 'resources') return null;
      if (parts.length === 7) return {kind:'resources', username, ip, appId};
      if (parts.length === 8 && /^\d+$/.test(parts[7])) return {kind:'resources', username, ip, appId, item:parts[7]};
      return null;
    } catch { return null; }
  }
  return {collection, path, parse};
})();
