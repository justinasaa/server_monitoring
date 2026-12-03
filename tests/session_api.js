/* Node test: simulate new JS context on F5, but retain persistent cookies. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '../frontend/api.js'), 'utf8');
const storage = new Map();
const key = 'server_monitoring_session';
let access, refresh, serial = 0, refreshes = 0, expired = false;
function pair() {
  serial++;
  access = 'x.' + Buffer.from(JSON.stringify({sub:'tester',role:'user',exp:Math.floor(Date.now()/1000)+900,jti:serial})).toString('base64url') + '.x';
  refresh = 'refresh-' + serial;
  expired = false;
  return {access_token:access, refresh_token:refresh, access_expires_in:900};
}
function start() {
  const context = vm.createContext({ TextDecoder, Uint8Array, atob, Date, setTimeout:()=>0, clearTimeout:()=>{},
    location:{protocol:'http:'}, navigator:{},
    document:{get cookie(){return [...storage].map(([k,v])=>k+'='+v).join('; ')},set cookie(value){const [entry,...flags]=value.split(';');const pos=entry.indexOf('=');const k=entry.slice(0,pos),v=entry.slice(pos+1);if(flags.some(f=>f.trim()==='Max-Age=0'))storage.delete(k);else storage.set(k,v)}},
    sessionStorage:{getItem:()=>null,removeItem:()=>{}},
    fetch:async (url, opts)=>{
      const body = opts.body ? JSON.parse(opts.body) : {};
      const response = (data,status=200)=>({status,ok:status<300,json:async()=>data});
      if(url.endsWith('/login')) return response(pair());
      if(url.endsWith('/refresh')) {
        if(!refresh || body.refresh_token!==refresh) return response({error:'Invalid refresh'},401);
        refreshes++; return response(pair());
      }
      if(url.endsWith('/logout')) { assert.equal(body.refresh_token,refresh); access=refresh=null;return response(null,204); }
      if(expired || !access || opts.headers.Authorization!=='Bearer '+access) return response({error:'Invalid access'},401);
      return response({data:[]});
    }});
  return vm.runInContext(code+'\nAPI;',context);
}
(async()=>{
 let api=start(); await api.login({username:'tester',password:'test'});
 assert.equal(JSON.parse(decodeURIComponent(storage.get(key))).refresh_token,refresh);
 const first=refresh;
 api=start(); assert.equal(api.restore().username,'tester'); await api.request('/users/tester/servers'); assert.equal(refreshes,0);
 expired=true; api=start(); api.restore(); await api.request('/users/tester/servers'); assert.equal(refreshes,1); assert.notEqual(refresh,first); assert.equal(JSON.parse(decodeURIComponent(storage.get(key))).refresh_token,refresh);
 api=start(); api.restore(); await api.request('/users/tester/servers'); assert.equal(refreshes,1);
 await api.refresh(); assert.equal(refreshes,2); assert.equal(JSON.parse(decodeURIComponent(storage.get(key))).refresh_token,refresh);
 await api.logout(); assert.equal(storage.has(key),false); assert.equal(start().restore(),null);
 await api.login({}); access=refresh=null; api=start(); api.restore(); await assert.rejects(api.request('/users/tester/servers')); assert.equal(storage.has(key),false);
 console.log('Session API test OK: reload, refresh rotation, logout, revoked session');
})().catch(err=>{console.error(err);process.exitCode=1;});
