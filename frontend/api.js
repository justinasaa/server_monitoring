/* Vienintelis modulis, kuris siunčia HTTP užklausas į Flask. Žetonai RAM ir ilgalaikiame slapuke (iki Refresh galiojimo pabaigos). */
const API = (() => {
  let tokens = null, account = null, pendingRefresh = null, timer = null, generation = 0;
  let onExpired = () => {};
  const base = '/api';
  const cookieName = 'server_monitoring_session';
  const legacyKey = 'server-monitoring.session.v1';
  const cookieFlags = '; Path=/; SameSite=Strict' + (location.protocol === 'https:' ? '; Secure' : '');

  function decodeClaims(token) {
    const raw = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(raw.padEnd(Math.ceil(raw.length / 4) * 4, '=')), c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function savedPair() {
    const prefix = cookieName + '=';
    const entry = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
    return entry ? JSON.parse(decodeURIComponent(entry.slice(prefix.length))) : null;
  }
  function save() {
    // Absoliutus JWT exp: F5 ir svetainės atidarymas galiojimo neprailgina.
    let exp = tokens.refresh_exp;
    if (!Number.isFinite(exp)) {
      try { exp = decodeClaims(tokens.refresh_token).exp; } catch { /* imituotas API */ }
    }
    if (!Number.isFinite(exp)) exp = Math.floor(Date.now() / 1000) + Number(tokens.refresh_expires_in || 604800);
    tokens.refresh_exp = exp;
    const age = Math.max(0, Math.floor(exp - Date.now() / 1000));
    document.cookie = cookieName + '=' + encodeURIComponent(JSON.stringify(tokens)) + '; Max-Age=' + age + cookieFlags;
    try { sessionStorage.removeItem(legacyKey); } catch { /* sena saugykla */ }
  }
  function forgetCookie() {
    document.cookie = cookieName + '=; Max-Age=0' + cookieFlags;
    try { sessionStorage.removeItem(legacyKey); } catch { /* sena saugykla */ }
  }

  async function send(path, method = 'GET', body, access) {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Neteisingas API kelias');
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (access) headers.Authorization = `Bearer ${access}`;
    let response;
    try {
      response = await fetch(base + path, { method, headers,
        body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', credentials: 'omit' });
    } catch { throw new Error('Nepavyko pasiekti API. Patikrinkite, ar serveris veikia.'); }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(data?.error || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    if (!data) throw new Error('API negrąžino JSON atsakymo');
    return data;
  }
  function clear(force = false) {
    let erase = true;
    if (!force && tokens) {
      try {
        const saved = savedPair();
        if (saved) {
          const own = decodeClaims(tokens.access_token), other = decodeClaims(saved.access_token);
          erase = own.sid === other.sid && own.sub === other.sub;
        }
      } catch { /* netaisyklingas slapukas */ }
    }
    generation++;
    clearTimeout(timer);
    tokens = account = pendingRefresh = null;
    if (erase) forgetCookie();
  }
  function accept(pair) {
    // JWT turinys čia naudojamas tik UI; tikrąsias teises tikrina Flask.
    if (typeof pair?.access_token !== 'string' || typeof pair?.refresh_token !== 'string' || !pair.refresh_token) throw new Error('Neteisinga žetonų pora');
    const claims = decodeClaims(pair.access_token);
    if (typeof claims.sub !== 'string' || !['admin','user'].includes(claims.role)) throw new Error('Neteisingi žetono duomenys');
    account = { username: claims.sub, role: claims.role };
    tokens = pair;
    save();
    // exp – absoliutus galiojimo laikas; perkrovimas jo neprailgina.
    const remaining = Number.isFinite(claims.exp) ? claims.exp * 1000 - Date.now() : pair.access_expires_in * 1000;
    scheduleRefresh(Math.max(1000, remaining - 60000));
  }
  function scheduleRefresh(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => refresh().catch(() => {}), delay);
  }
  function restore() {
    try {
      let saved = savedPair();
      // Vienkartinis ankstesnės sessionStorage versijos perkėlimas.
      if (!saved) {
        const legacy = sessionStorage.getItem(legacyKey);
        if (legacy) saved = JSON.parse(legacy);
      }
      if (!saved) return null;
      if (Number.isFinite(saved.refresh_exp) && saved.refresh_exp * 1000 <= Date.now()) { clear(); return null; }
      accept(saved);
      // Pirmoji apsaugota API užklausa patikrins sesiją ir prireikus atnaujins žetonus.
      return account;
    } catch { clear(); return null; }
  }
  async function login(body) {
    clear(true);
    const current = generation;
    const pair = await send('/login', 'POST', body);
    if (current !== generation) throw new Error('Prisijungimas nutrauktas');
    accept(pair);
    return account;
  }
  function refresh() {
    if (pendingRefresh) return pendingRefresh;
    if (!tokens) return Promise.reject(new Error('Prisijunkite iš naujo'));
    const current = generation;
    const old = tokens.refresh_token;
    const rotate = async () => {
      if (generation !== current || !tokens) throw new Error('Sesija baigta');
      const saved = savedPair();
      if (saved && saved.refresh_token !== old) {
        const active = decodeClaims(tokens.access_token);
        const shared = decodeClaims(saved.access_token);
        if (active.sub !== shared.sub || active.sid !== shared.sid) {
          // Kita kortelė prisijungė kita sesija; jos slapuko neliečiame.
          const error = new Error('Sesija pakeista kitoje kortelėje');
          error.sessionChanged = true;
          throw error;
        }
        accept(saved);
        return account;
      }
      const pair = await send('/refresh', 'POST', { refresh_token: old });
      if (generation !== current) throw new Error('Sesija baigta');
      accept(pair);
      return account;
    };
    pendingRefresh = (async () => {
      try {
        return await (navigator.locks ? navigator.locks.request(cookieName, rotate) : rotate());
      } catch (error) {
        if (generation === current) {
          if (error.sessionChanged) {
            generation++; clearTimeout(timer); tokens = account = pendingRefresh = null; onExpired();
          } else if (error.status === 401 || error.status === 403) { clear(); onExpired(); }
          else scheduleRefresh(30000); // laikina tinklo/serverio klaida: sesijos neištrinti
        }
        throw error;
      } finally { if (generation === current) pendingRefresh = null; }
    })();
    return pendingRefresh;
  }
  async function request(path, method = 'GET', body) {
    if (!tokens) throw new Error('Prisijunkite iš naujo');
    const current = generation, old = tokens.access_token;
    try { return await send(path, method, body, old); }
    catch (error) {
      if (error.status !== 401 || generation !== current || !tokens) throw error;
      if (tokens.access_token === old) await refresh();
      if (generation !== current || !tokens) throw new Error('Sesija baigta');
      return send(path, method, body, tokens.access_token);
    }
  }
  async function logout(all = false) {
    try {
      if (pendingRefresh) await pendingRefresh;
      if (tokens && all) await request('/logout-all', 'POST');
      else if (tokens) {
        const saved = savedPair();
        const active = decodeClaims(tokens.access_token);
        const shared = saved && decodeClaims(saved.access_token);
        if (shared && shared.sid === active.sid && shared.sub === active.sub) tokens = saved;
        await send('/logout', 'POST', { refresh_token: tokens.refresh_token });
      }
    } finally { clear(); }
  }
  return { login, request, refresh, logout, clear, restore, register: body => send('/register','POST',body),
    account: () => account, onExpired: callback => { onExpired = callback; } };
})();
