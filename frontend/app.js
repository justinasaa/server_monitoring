/* UI būsena: pasirinktas objektas, hierarchija, filtrai ir puslapis. */
const $ = id => document.getElementById(id);
const enc = value => encodeURIComponent(value);
const state = { kind:'servers', username:null, ip:null, appId:null, item:null, detail:null, page:1, filters:{}, serial:0, profile:null };
const metrics = [['cpu_usage','CPU'],['gpu_usage','GPU'],['ram_usage','RAM']];
const roles = [['user','Naudotojas'],['admin','Administratorius']];
const config = {
  users: { title:'Naudotojai', one:'Naudotojas', key:'username', fields:['username','role','name','surname','mail'], filters:['username','role','name','surname','mail'], child:'servers', childLabel:'Serveriai' },
  servers: { title:'Serveriai', one:'Serveris', key:'ip', fields:['ip','owner_username'], filters:['ip'], child:'apps', childLabel:'Programos' },
  apps: { title:'Programos', one:'Programa', key:'id', fields:['name','version','id','server_ip'], filters:['name','version'], child:'resources', childLabel:'Resursai' },
  resources: { title:'Resursų matavimai', one:'Matavimas', key:'id', fields:['id','name','value','datetime','app_id'], filters:['name','min_value','max_value','from','to'] },
  dashboard: { title:'Sistemos suvestinė', one:'Naudotojas', key:'username', fields:['username','role','name','server_count','servers'], filters:['username','role','server_ip'], child:'servers', childLabel:'Serveriai' }
};
const labels = { username:'Naudotojo vardas', role:'Rolė', name:'Pavadinimas', surname:'Pavardė', mail:'El. paštas', password:'Slaptažodis', ip:'IP adresas', owner_username:'Savininkas', id:'ID', version:'Versija', server_ip:'Serverio IP', app_id:'Programos ID', value:'Reikšmė', datetime:'Data ir laikas (UTC)', min_value:'Min. reikšmė', max_value:'Maks. reikšmė', from:'Nuo (UTC)', to:'Iki (UTC)', server_count:'Serverių sk.', servers:'Serveriai', per_page:'Įrašų puslapyje' };
function fieldLabel(key, kind) {
  if (key === 'name' && ['users','dashboard'].includes(kind)) return 'Vardas';
  if (key === 'name' && kind === 'apps') return 'Programos pavadinimas';
  if (key === 'name' && kind === 'resources') return 'Resurso tipas';
  return labels[key] || key;
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, fn, cls = 'secondary') {
  const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', fn); return b;
}
let noticeTimer;
function notice(text, error = false) {
  clearTimeout(noticeTimer); $('notice-text').textContent = text;
  $('notice').dataset.error = String(error); $('notice').hidden = false;
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, error ? 11000 : 4500);
}
function fail(error) { notice(error.message || String(error), true); }
function setBusy(form, busy) {
  form.querySelectorAll('button[type="submit"]').forEach(b => b.disabled = busy);
  form.setAttribute('aria-busy', String(busy));
}
function formObject(form) { return Object.fromEntries(new FormData(form)); }
function collection(kind = state.kind) { return Router.collection(kind, state); }
function syncUrl(mode = 'push') {
  const path = Router.path(state);
  const query = new URLSearchParams();
  if (state.item == null && state.kind !== 'profile') {
    Object.entries(state.filters).forEach(([key,value]) => query.set(key,value));
    if (state.page !== 1) query.set('page',String(state.page));
  }
  const url = path + (query.size ? '?' + query : '');
  if (location.pathname + location.search !== url) history[mode === 'replace' ? 'replaceState' : 'pushState'](null,'',url);
}
function fromUrl() {
  const user = API.account();
  if (!user) return;
  const route = Router.parse(location.pathname);
  if (!route || route.kind === 'home') {
    navigate('servers',{username:user.username,ip:null,appId:null},'replace');
    if (!route) notice('Nuoroda neatpažinta.',true);
    return;
  }
  if (route.kind === 'users' && route.item === user.username) {
    navigate('profile',{username:user.username,ip:null,appId:null},'replace'); return;
  }
  const params = new URLSearchParams(location.search);
  const rawPage = Number(params.get('page') || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const filters = Object.fromEntries([...params].filter(([key,value]) => value && [...config[route.kind].filters,'per_page'].includes(key)));
  navigate(route.kind,{username:null,ip:null,appId:null,...route,page,filters},'replace');
}
function itemPath(kind, row) {
  // HATEOAS: serverio pateiktas self kelias naudojamas detalėms ir CRUD.
  return row._links?.self || collection(kind) + '/' + enc(row[config[kind].key]);
}
function authTab(register) {
  $('login-form').hidden = register; $('register-form').hidden = !register;
  $('login-tab').setAttribute('aria-pressed', String(!register));
  $('register-tab').setAttribute('aria-pressed', String(register));
}
function updateAuth() {
  const user = API.account();
  $('auth-view').hidden = !!user; $('workspace').hidden = !user;
  $('logout').hidden = !user;
  document.querySelectorAll('[data-nav]').forEach(b => {
    b.hidden = !user || (['users','dashboard'].includes(b.dataset.nav) && user.role !== 'admin');
  });
  if (user) $('identity').textContent = `${user.username} · ${user.role === 'admin' ? 'Administratorius' : 'Naudotojas'}`;
  else { state.serial++; state.profile = null; closeModal(); $('table-body').replaceChildren(); }
}
function closeMenu() {
  $('main-nav').classList.remove('open'); $('menu-toggle').setAttribute('aria-expanded','false');
}
function navigate(kind, context = {}, mode = 'push') {
  if (!API.account()) return;
  Object.assign(state, { kind, item:null, detail:null, page:1, filters:{}, ...context });
  if (kind === 'profile') state.username = API.account().username;
  syncUrl(mode);
  state.serial++; closeModal(); closeMenu();
  $('detail-panel').hidden = true;
  document.querySelectorAll('[data-nav]').forEach(b => {
    if (b.dataset.nav === kind || (b.dataset.nav === 'servers' && ['apps','resources'].includes(kind))) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  if (kind === 'profile') { loadProfile(); return; }
  if (state.item != null) { loadDetail(); return; }
  $('profile-panel').hidden = true; $('data-panel').hidden = false; $('stats').hidden = false;
  $('page-title').textContent = config[kind].title;
  $('page-description').textContent = kind === 'dashboard' ? 'Visi naudotojai ir jų serveriai.' : 'Peržiūrėkite, kurkite, redaguokite ir šalinkite įrašus.';
  $('add-item').hidden = kind === 'dashboard';
  $('add-item').textContent = '+ Pridėti';
  renderBreadcrumbs(); renderFilters(); load();
}
function renderBreadcrumbs() {
  const nav = $('breadcrumbs'); nav.replaceChildren();
  if (API.account().role === 'admin') nav.append(button('Naudotojai', () => navigate('users'), ''));
  if (['servers','apps','resources'].includes(state.kind)) {
    if (nav.childNodes.length) nav.append(el('span','/'));
    nav.append(button(state.username + ' / Serveriai', () => navigate('servers'), ''));
  }
  if (['apps','resources'].includes(state.kind)) nav.append(el('span','/'), button(state.ip + ' / Programos', () => navigate('apps'), ''));
  if (state.kind === 'resources') {
    const appId = state.appId;
    const appPath = Router.collection('apps',state) + '/' + enc(appId);
    const appLabel = el('span', 'Kraunamas programos pavadinimas…');
    const resourceLabel = el('span','Resursai');
    nav.append(el('span','/'), appLabel, el('span','/'), resourceLabel);
    // Tiesiogiai atidarius URL pavadinimas gaunamas pagal programos ID.
    API.request(appPath).then(app => {
      appLabel.textContent = app.name || `Programa #${appId}`;
    }).catch(() => { appLabel.textContent = `Programa #${appId}`; });
  }
  if (state.kind === 'dashboard') nav.append(el('span','/ Suvestinė'));
}
function makeInput(key, value = '', options = {}) {
  const {kind = state.kind, filter = false, required = false} = options;
  const label = el('label', fieldLabel(key, kind));
  let input;
  const choices = key === 'role' ? roles : key === 'name' && kind === 'resources' ? metrics : null;
  if (choices) {
    input = el('select');
    if (filter) input.append(new Option('Visi',''));
    choices.forEach(([v,t]) => input.append(new Option(t,v)));
  } else {
    input = el('input');
    input.type = ['value','min_value','max_value','per_page'].includes(key) ? 'number' : ['datetime','from','to'].includes(key) ? 'datetime-local' : key === 'mail' ? 'email' : key === 'password' ? 'password' : 'text';
    if (input.type === 'number') input.step = 'any';
    if (key === 'per_page') { input.min = 1; input.max = 100; input.step = 1; }
    if (input.type === 'datetime-local') input.step = 1;
    if (key === 'ip' && !filter) input.placeholder = '192.168.1.10 arba IPv6';
    if (key === 'username' && !filter) input.pattern = '[A-Za-z0-9_.\\-]{1,64}';
    if (key === 'password') input.autocomplete = 'new-password';
  }
  input.name = key; input.required = required;
  if (input.type === 'datetime-local') value = String(value).replace(' ','T');
  input.value = value === '' && choices && !filter ? choices[0][0] : value;
  label.append(input); return label;
}
function renderFilters() {
  const form = $('filters'); form.replaceChildren();
  config[state.kind].filters.forEach(key => form.append(makeInput(key,state.filters[key] || '',{filter:true})));
  form.append(makeInput('per_page',state.filters.per_page || '10',{filter:true,required:true}));
  const actions = el('div',undefined,'filter-actions');
  const submit = el('button','Filtruoti','primary'); submit.type = 'submit';
  actions.append(submit,button('Išvalyti',()=>{ state.filters={}; state.page=1; syncUrl(); renderFilters(); load(); }));
  form.append(actions);
}
function displayValue(value, key) {
  if (key === 'servers' && Array.isArray(value)) return value.map(s => s.ip).join(', ') || '—';
  return value == null ? '—' : String(value);
}
function renderStats(data) {
  const host = $('stats'); host.replaceChildren();
  const cards = [['Įrašų iš viso',data.pagination.total_items],['Šiame puslapyje',data.data.length],['Puslapis',`${data.pagination.page} / ${Math.max(1,data.pagination.total_pages)}`]];
  cards.forEach(([title,value]) => { const card = el('div',undefined,'stat'); card.append(el('span',title),el('strong',value)); host.append(card); });
}
async function load() {
  const serial = ++state.serial, kind = state.kind, cfg = config[kind];
  if (!cfg) return;
  $('loading').hidden = false; $('empty').hidden = true; $('table-body').replaceChildren(); $('stats').replaceChildren(); $('page-info').textContent = '';
  $('prev').disabled = $('next').disabled = true;
  const head = el('tr'); cfg.fields.forEach(key => head.append(el('th',fieldLabel(key,kind)))); head.append(el('th','Veiksmai')); $('table-head').replaceChildren(head);
  try {
    const query = new URLSearchParams({...state.filters,page:state.page});
    const data = await API.request(collection(kind)+'?'+query);
    if (serial !== state.serial) return;
    if (state.page > Math.max(1,data.pagination.total_pages)) { state.page = Math.max(1,data.pagination.total_pages); syncUrl('replace'); return load(); }
    renderStats(data);
    data.data.forEach(row => {
      const tr = el('tr'); cfg.fields.forEach(key => tr.append(el('td',displayValue(row[key],key))));
      const td = el('td'), actions = el('div',undefined,'actions');
      if (cfg.child) actions.append(button(cfg.childLabel,()=>openChild(kind,row),'primary'));
      const actual = kind === 'dashboard' ? 'users' : kind;
      actions.append(button('Peržiūrėti',()=>details(actual,row)),button('Redaguoti',()=>editExisting(actual,row)),button('Trinti',()=>deleteDialog(actual,row),'danger'));
      td.append(actions); tr.append(td); $('table-body').append(tr);
    });
    $('empty').hidden = data.data.length !== 0;
    $('page-info').textContent = `Puslapis ${data.pagination.page} iš ${Math.max(1,data.pagination.total_pages)} · ${data.pagination.total_items} įrašų`;
    $('prev').disabled = !data._links.previous; $('next').disabled = !data._links.next;
  } catch (error) { if (serial === state.serial) fail(error); }
  finally { if (serial === state.serial) $('loading').hidden = true; }
}
function openChild(kind,row) {
  if (kind === 'users' || kind === 'dashboard') navigate('servers',{username:row.username,ip:null,appId:null});
  else if (kind === 'servers') navigate('apps',{ip:row.ip,appId:null});
  else if (kind === 'apps') navigate('resources',{appId:row.id});
}
function showModal(title, content) {
  $('modal-title').textContent = title; $('modal-body').replaceChildren(content);
  if (!$('modal').open) $('modal').showModal();
}
function closeModal() { if ($('modal').open) $('modal').close(); }
function definition(row,kind) {
  const dl = el('dl'); config[kind].fields.forEach(key => dl.append(el('dt',fieldLabel(key,kind)),el('dd',displayValue(row[key],key)))); return dl;
}
function details(kind,row) {
  const route = Router.parse(itemPath(kind,row));
  if (!route) { notice('Neteisinga objekto nuoroda.',true); return; }
  if (kind === 'users' && row.username === API.account().username) {
    navigate('profile',{username:row.username}); return;
  }
  navigate(route.kind,route);
}
async function loadDetail() {
  const serial = ++state.serial, kind = state.kind, path = Router.path(state);
  $('profile-panel').hidden = true; $('data-panel').hidden = true; $('stats').hidden = true;
  $('add-item').hidden = true; $('detail-panel').hidden = false;
  $('page-title').textContent = config[kind].one;
  $('page-description').textContent = 'Objekto informacija ir susiję veiksmai.';
  renderBreadcrumbs();
  $('breadcrumbs').append(el('span','/'),el('span',String(state.item)));
  $('detail-data').replaceChildren(el('dt','Būsena'),el('dd','Kraunama…'));
  $('detail-actions').replaceChildren(button('Grįžti į sąrašą',()=>navigate(kind)));
  state.detail = null;
  try {
    const row = await API.request(path);
    if (serial !== state.serial) return;
    state.detail = row;
    if (kind === 'apps') {
      $('page-title').textContent = row.name || config[kind].one;
      $('breadcrumbs').childNodes[$('breadcrumbs').childNodes.length-1].textContent = row.name || String(state.item);
    }
    $('detail-data').replaceChildren(...definition(row,kind).childNodes);
    const actions = $('detail-actions');
    if (config[kind].child) actions.append(button(config[kind].childLabel,()=>openChild(kind,row),'primary'));
    actions.append(button('Redaguoti',()=>editExisting(kind,row)),button('Trinti',()=>deleteDialog(kind,row),'danger'));
  } catch(error) {
    if(serial === state.serial) { $('detail-data').replaceChildren(el('dt','Klaida'),el('dd',error.message)); fail(error); }
  }
}
async function editExisting(kind,row) {
  try { const path = itemPath(kind,row), data = await API.request(path); editDialog(kind,data,path); } catch(error) { fail(error); }
}
function editDialog(kind,row = null,path = collection(kind)) {
  const creating = !row, form = el('form'), cfg = config[kind];
  const keys = { users: creating ? ['username','role','name','surname','mail','password'] : ['role','name','surname','mail','password'], servers:['ip'], apps:['name','version'], resources:['name','value','datetime'] }[kind].filter(k => k !== 'role' || API.account().role === 'admin');
  keys.forEach(key => form.append(makeInput(key,row?.[key] ?? '',{kind,required:!(key==='datetime' && creating) && !(key==='password' && !creating)})));
  if (kind === 'resources') form.append(el('p','Laikas UTC. Kuriant galima palikti tuščią – API įrašys dabartinį UTC laiką.','muted small'));
  if (!creating) {
    const group = el('fieldset'); group.append(el('legend','Atnaujinimo metodas'));
    [['PUT','Pakeisti visus laukus (PUT)'],['PATCH','Tik pakeistus laukus (PATCH)']].forEach(([value,text])=>{
      const label = el('label'), radio = el('input'); radio.type='radio'; radio.name='_method'; radio.value=value; radio.checked=value==='PUT'; label.append(radio,document.createTextNode(text)); group.append(label);
    }); form.append(group);
  }
  const errorText = el('p','','form-error'); errorText.setAttribute('role','alert');
  const actions = el('div',undefined,'modal-actions'), submit=el('button',creating?'Sukurti':'Išsaugoti','primary'); submit.type='submit';
  actions.append(button('Atšaukti',closeModal),submit); form.append(errorText,actions);
  form.addEventListener('submit',async event => {
    event.preventDefault(); setBusy(form,true); errorText.textContent='';
    try {
      const body=formObject(form), method=creating?'POST':body._method; delete body._method;
      if (!creating && !body.password) delete body.password;
      // Backend leidžia praleisti nepakeistą rolę net PUT atveju.
      if (!creating && kind==='users' && body.role===row.role) delete body.role;
      if (kind==='resources') {
        body.value=Number(body.value);
        if (body.datetime) body.datetime=body.datetime.replace('T',' '); else delete body.datetime;
      }
      if (method==='PATCH') {
        Object.keys(body).forEach(key=>{
          const before=key==='datetime'?String(row[key]).replace('T',' '):row[key];
          if (body[key]===before || (key==='datetime' && String(body[key])+':00'===before)) delete body[key];
        });
        if (!Object.keys(body).length) throw new Error('Nėra pakeistų laukų');
      }
      const saved = await API.request(path,method,body); closeModal(); notice(creating?'Įrašas sukurtas':'Pakeitimai išsaugoti');
      if (kind==='users' && row?.username===API.account()?.username && (body.password || (body.role && body.role!==row.role))) { API.clear(); updateAuth(); notice('Paskyros duomenys pakeisti. Prisijunkite iš naujo.'); }
      else if (state.item != null && kind === 'servers' && saved.ip !== row.ip) navigate('servers',{ip:saved.ip,item:saved.ip},'replace');
      else reloadCurrent();
    } catch(error) { errorText.textContent=error.message; } finally { setBusy(form,false); }
  });
  showModal((creating?'Sukurti: ':'Redaguoti: ')+(kind === 'apps' && row ? (row.name || cfg.one) : cfg.one),form);
}
function deleteDialog(kind,row) {
  const wrap=el('div'), path=itemPath(kind,row), actions=el('div',undefined,'modal-actions');
  wrap.append(el('p',`Ar tikrai ištrinti: ${kind === 'apps' ? (row.name || row.id) : row[config[kind].key]}? Veiksmo atšaukti negalima. Susietus objektus pirmiausia gali reikėti ištrinti atskirai.`));
  const errorText=el('p','','form-error'); errorText.setAttribute('role','alert');
  const remove=button('Ištrinti',async()=>{
    remove.disabled=true;
    try { await API.request(path,'DELETE'); closeModal(); notice('Įrašas ištrintas');
      if (kind==='users' && row.username===API.account()?.username) { API.clear(); history.replaceState(null,'','/'); updateAuth(); } else if (state.item != null) navigate(kind,{},'replace'); else reloadCurrent();
    } catch(error) { errorText.textContent=error.message; } finally { remove.disabled=false; }
  },'danger');
  actions.append(button('Atšaukti',closeModal),remove); wrap.append(errorText,actions); showModal('Patvirtinti trynimą',wrap);
}
async function loadProfile() {
  const serial=++state.serial; $('data-panel').hidden=true; $('stats').hidden=true; $('add-item').hidden=true; $('breadcrumbs').replaceChildren();
  $('profile-panel').hidden=false; $('page-title').textContent='Paskyra'; $('page-description').textContent='Asmeniniai duomenys ir prisijungimo sesijos.';
  state.profile=null; $('profile-data').replaceChildren(el('dt','Būsena'),el('dd','Kraunama…')); $('edit-profile').disabled=$('delete-profile').disabled=true;
  try {
    const row=await API.request('/users/'+enc(API.account().username)); if(serial!==state.serial)return;
    state.profile=row; const dl=definition(row,'users'); $('profile-data').replaceChildren(...dl.childNodes); $('edit-profile').disabled=$('delete-profile').disabled=false;
  } catch(error) { if(serial===state.serial)fail(error); }
}
function reloadCurrent() { if(state.kind==='profile')loadProfile(); else if(state.item != null)loadDetail(); else load(); }
async function signOut(all=false) { try { await API.logout(all); notice(all?'Visos sesijos atšauktos':'Atsijungta'); } catch(error) { notice('Vietinė sesija uždaryta; API atsijungimo nepatvirtino: '+error.message,true); } finally { history.replaceState(null,'','/'); updateAuth(); } }
$('login-tab').onclick=()=>authTab(false); $('register-tab').onclick=()=>authTab(true);
$('login-form').onsubmit=async event=>{
  event.preventDefault(); const form=event.currentTarget; setBusy(form,true);
  try { const user=await API.login(formObject(form)); form.reset(); updateAuth(); fromUrl(); notice('Prisijungta'); } catch(error){fail(error);} finally{setBusy(form,false);}
};
$('register-form').onsubmit=async event=>{
  event.preventDefault(); const form=event.currentTarget; setBusy(form,true);
  try { const body=formObject(form); await API.register(body); form.reset(); authTab(false); $('login-form').elements.username.value=body.username; notice('Paskyra sukurta. Prisijunkite.'); } catch(error){fail(error);} finally{setBusy(form,false);}
};
$('filters').onsubmit=event=>{event.preventDefault(); state.filters=Object.fromEntries(Object.entries(formObject(event.currentTarget)).filter(([,v])=>v.trim()!=='')); state.page=1; syncUrl(); load();};
$('prev').onclick=()=>{state.page--;syncUrl();load();}; $('next').onclick=()=>{state.page++;syncUrl();load();}; $('reload').onclick=()=>load();
$('add-item').onclick=()=>editDialog(state.kind); $('modal-close').onclick=closeModal; $('notice-close').onclick=()=>{$('notice').hidden=true;};
$('menu-toggle').onclick=()=>{const open=$('main-nav').classList.toggle('open');$('menu-toggle').setAttribute('aria-expanded',String(open));};
document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>navigate(b.dataset.nav,b.dataset.nav==='servers'?{username:API.account().username,ip:null,appId:null}:{}));
$('logout').onclick=()=>signOut(); $('logout-all').onclick=()=>signOut(true);
$('edit-profile').onclick=()=>{if(state.profile)editExisting('users',state.profile);}; $('delete-profile').onclick=()=>{if(state.profile)deleteDialog('users',state.profile);};
$('refresh-token').onclick=async()=>{try{await API.refresh();notice('JWT žetonų pora atnaujinta');}catch(error){fail(error);}};
API.onExpired(()=>{updateAuth();notice('Sesija pasibaigė. Prisijunkite iš naujo.',true);});
const restoredUser = API.restore();
updateAuth();
window.addEventListener('popstate',()=>{ if (API.account()) fromUrl(); });
if (restoredUser) fromUrl();
