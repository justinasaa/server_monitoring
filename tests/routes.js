/* Node testas: maršrutų parsavimas, UI navigacijos būsena, imituota istorija ir API. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,'../frontend',name),'utf8');
const calls = [], handlers = {}, nodes = new Map(), historyUrls = [];
class Node {
  constructor(){this.childNodes=[];this.dataset={};this.hidden=false;this.open=false;this.classList={remove(){},toggle(){}};this.style={};}
  append(...x){this.childNodes.push(...x)}
  replaceChildren(...x){this.childNodes=x}
  setAttribute(){} removeAttribute(){} addEventListener(){} querySelectorAll(){return []}
  close(){this.open=false} showModal(){this.open=true}
}
const user={username:'foisd',role:'user'};
const loc = {pathname:'/',search:''};
function setUrl(url){const parsed=new URL(url,'http://localhost');loc.pathname=parsed.pathname;loc.search=parsed.search;historyUrls.push(url)}
const api={account:()=>user,restore:()=>user,onExpired(){},request:async url=>{
  calls.push(url);
  if(url.includes('?')) return {data:[],pagination:{page:1,total_items:0,total_pages:0},_links:{previous:null,next:null}};
  return {ip:'192.0.2.1',name:'nginx',version:'9.9',id:1,username:'foisd'};
}};
const context=vm.createContext({API:api, URLSearchParams, location:loc,history:{pushState:(_a,_b,url)=>setUrl(url),replaceState:(_a,_b,url)=>setUrl(url)},
  window:{addEventListener:(name,fn)=>handlers[name]=fn},
  document:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)},querySelectorAll:()=>[],createElement:()=>new Node()},
  Option:function(){},setTimeout:()=>0,clearTimeout(){}});
const run = code=>vm.runInContext(code,context);
run(read('router.js'));run(read('app.js'));
const routes=['/users','/users/foisd','/users/foisd/servers','/users/foisd/servers/192.0.2.1','/users/foisd/servers/192.0.2.1/apps','/users/foisd/servers/192.0.2.1/apps/1','/users/foisd/servers/192.0.2.1/apps/1/resources','/users/foisd/servers/192.0.2.1/apps/1/resources/42','/dashboard','/users/foisd/servers/2001%3Adb8%3A%3A1/apps'];
for(const url of routes)assert.equal(run(`Router.path(Router.parse(${JSON.stringify(url)}))`),url);
assert.equal(run("Router.parse('/users/a/servers/x/apps/nope')"),null);
assert.equal(run("Router.parse('/users/%2F/servers')"),null);
assert.equal(loc.pathname,'/users/foisd/servers');
run("openChild('servers',{ip:'192.0.2.1'})");assert.equal(loc.pathname,routes[4]);
run("openChild('apps',{id:1})");assert.equal(loc.pathname,routes[6]);
run("details('resources',{id:42})");assert.equal(loc.pathname,routes[7]);assert.equal(calls.at(-1),routes[7]);
setUrl(routes[4]);handlers.popstate();assert.equal(run('state.kind'),'apps');assert.equal(run('state.ip'),'192.0.2.1');
setUrl(routes[7]);run('fromUrl()');assert.equal(run('state.item'),'42');assert.equal(calls.at(-1),routes[7]);
setUrl(routes[1]);run('fromUrl()');assert.equal(run('state.kind'),'profile');assert.equal(calls.at(-1),routes[1]);
setUrl(routes[6]+'?name=ram_usage');run('fromUrl()');assert.equal(run('state.filters.name'),'ram_usage');assert.ok(calls.at(-1).includes('name=ram_usage'));
console.log('Route test OK: 10 paths, nested UI navigation, detail, history event, direct path, query, IPv6.');

// Programos pavadinimas (ne versija) detalėse ir resursų hierarchijoje.
(async()=>{
  assert.equal(run("config.apps.fields[0]"),'name');
  assert.equal(run("fieldLabel('name','apps')"),'Programos pavadinimas');
  const html=read('index.html');
  assert.ok(!html.includes('href="/api/docs"'));
  assert.ok(!html.includes('href="/api/openapi.json"'));
  setUrl(routes[5]);run('fromUrl()');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes.get('page-title').textContent,'nginx');
  assert.equal(nodes.get('breadcrumbs').childNodes.at(-1).textContent,'nginx');
  setUrl(routes[6]);run('fromUrl()');
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(nodes.get('breadcrumbs').childNodes.some(node=>node.textContent==='nginx'));
  assert.ok(!nodes.get('breadcrumbs').childNodes.some(node=>node.textContent==='9.9'));
  console.log('App name and hidden API navigation: OK');
})().catch(error=>{console.error(error);process.exitCode=1;});
