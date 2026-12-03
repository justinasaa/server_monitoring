"""Pasirinktinis UI smoke test su imituotu API, ne tikru Flask.
Paleisti įdiegus playwright ir Chromium: python tests/smoke_ui.py
"""
from pathlib import Path
import os
import re
import json
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'frontend'
html = (ROOT / 'index.html').read_text()
html = re.sub(r'<script[^>]+src=.*?</script>', '', html)
html = html.replace('<link rel="stylesheet" href="/style.css">', '')
css = '\n'.join((ROOT/'style.css').read_text().splitlines()[1:])

with sync_playwright() as pw:
    options = {'headless': True, 'args': ['--no-sandbox']}
    if os.environ.get('CHROMIUM_PATH'):
        options['executable_path'] = os.environ['CHROMIUM_PATH']
    browser = pw.chromium.launch(**options)
    page = browser.new_page(viewport={'width':1280,'height':800})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('http://127.0.0.1:8765/**', lambda route: route.fulfill(status=200, content_type='text/html', body=html))
    page.goto('http://127.0.0.1:8765/')
    page.add_style_tag(content=css)
    page.evaluate('''() => {
      window.calls=[]; window.records={}; window.role='user';
      const token=()=>({access_token:'x.'+btoa(JSON.stringify({sub:'tester',role:window.role}))+'.x',refresh_token:'refresh',access_expires_in:900});
      const respond=(data,status=200)=>new Response(status===204?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
      window.fetch=async (url, opts={})=>{
        const path=url.split('?')[0].replace(/^\\/api/,''), method=opts.method||'GET', body=opts.body?JSON.parse(opts.body):null;
        window.calls.push({path,method,body});
        if(path==='/register')return respond(body,201);
        if(path==='/login'||path==='/refresh')return respond(token());
        if(path.startsWith('/logout'))return respond(null,204);
        if(path==='/users/tester')return respond({username:'tester',name:'Test',surname:'User',role:window.role,mail:'test@example.test',_links:{self:path}});
        if(path==='/dashboard'||path==='/users')return respond({data:[],pagination:{page:1,total_pages:0,total_items:0},_links:{previous:null,next:null}});
        if(method==='POST'){
          const key=path.endsWith('/servers')?body.ip:1;
          const row={...body,id:1,owner_username:'tester',server_ip:'192.0.2.1',app_id:1,datetime:body.datetime||'2026-01-01 10:00:00',_links:{self:path+'/'+key}};
          (records[path]??=[]).push(row);return respond(row,201);
        }
        if(records[path]||/\\/(servers|apps|resources)$/.test(path)){
          const data=records[path]||[];
          return respond({data,pagination:{page:1,total_pages:data.length?1:0,total_items:data.length},_links:{previous:null,next:null}});
        }
        const parent=path.substring(0,path.lastIndexOf('/')), rows=records[parent]||[], idx=rows.findIndex(r=>r._links.self===path);
        if(idx<0)return respond({error:'Not found'},404);
        if(method==='DELETE'){rows.splice(idx,1);return respond(null,204);}
        if(method==='PUT'||method==='PATCH')Object.assign(rows[idx],body);
        return respond(rows[idx]);
      };
    }''')
    page.add_script_tag(content=(ROOT/'api.js').read_text())
    page.add_script_tag(content=(ROOT/'router.js').read_text())
    page.add_script_tag(content=(ROOT/'app.js').read_text())
    page.locator('#register-tab').click()
    for key,value in {'username':'tester','name':'Test','surname':'User','mail':'test@example.test','password':'Strong-test-123'}.items():
        page.locator(f'#register-form [name={key}]').fill(value)
    page.locator('#register-form button[type=submit]').click()
    expect(page.locator('#login-form')).to_be_visible()
    page.locator('#login-form [name=password]').fill('Strong-test-123')
    page.locator('#login-form button[type=submit]').click()
    expect(page.locator('#page-title')).to_have_text('Serveriai')
    expect(page.locator('#empty')).to_be_visible()
    assert page.locator('[data-nav=users]').is_hidden()
    page.locator('#add-item').click()
    page.locator('#modal [name=ip]').fill('192.0.2.1')
    page.locator('#modal button[type=submit]').click()
    expect(page.locator('#table-body')).to_contain_text('192.0.2.1')
    page.get_by_role('button',name='Peržiūrėti',exact=True).click()
    expect(page.locator('#detail-data')).to_contain_text('192.0.2.1')
    assert page.url.endswith('/users/tester/servers/192.0.2.1')
    page.go_back()
    expect(page.locator('#table-body')).to_contain_text('192.0.2.1')
    page.get_by_role('button',name='Programos',exact=True).click()
    expect(page.locator('#page-title')).to_have_text('Programos')
    assert page.url.endswith('/users/tester/servers/192.0.2.1/apps')
    page.locator('#add-item').click()
    page.locator('#modal [name=name]').fill('nginx')
    page.locator('#modal [name=version]').fill('1')
    page.locator('#modal button[type=submit]').click()
    expect(page.locator('#table-body')).to_contain_text('nginx')
    page.get_by_role('button',name='Redaguoti',exact=True).click()
    page.locator('#modal [name=version]').fill('2')
    page.locator('#modal input[value=PATCH]').check()
    page.locator('#modal button[type=submit]').click()
    expect(page.locator('#table-body')).to_contain_text('2')
    page.get_by_role('button',name='Resursai',exact=True).click()
    expect(page.locator('#page-title')).to_have_text('Resursų matavimai')
    assert page.url.endswith('/users/tester/servers/192.0.2.1/apps/1/resources')
    page.locator('#add-item').click()
    page.locator('#modal [name=name]').select_option('ram_usage')
    page.locator('#modal [name=value]').fill('42.5')
    page.locator('#modal [name=datetime]').fill('2026-01-01T10:00')
    page.locator('#modal button[type=submit]').click()
    expect(page.locator('#table-body')).to_contain_text('42.5')
    page.get_by_role('button',name='Redaguoti',exact=True).click()
    page.locator('#modal [name=value]').fill('50')
    page.locator('#modal button[type=submit]').click()
    expect(page.locator('#table-body')).to_contain_text('50')
    page.get_by_role('button',name='Trinti',exact=True).click()
    page.get_by_role('button',name='Ištrinti',exact=True).click()
    expect(page.locator('#empty')).to_be_visible()
    page.locator('#refresh-token').click()
    expect(page.locator('#notice')).to_contain_text('atnaujinta')
    page.set_viewport_size({'width':390,'height':844})
    expect(page.locator('#menu-toggle')).to_be_visible()
    page.locator('#menu-toggle').click()
    expect(page.locator('[data-nav=profile]')).to_be_visible()
    page.locator('[data-nav=profile]').click()
    expect(page.locator('#profile-data')).to_contain_text('test@example.test')
    page.locator('#logout-all').click()
    expect(page.locator('#login-form')).to_be_visible()
    page.evaluate("window.role='admin'")
    page.locator('#login-form [name=username]').fill('tester')
    page.locator('#login-form [name=password]').fill('Strong-test-123')
    page.locator('#login-form button[type=submit]').click()
    page.locator('#menu-toggle').click()
    expect(page.locator('[data-nav=dashboard]')).to_be_visible()
    page.locator('[data-nav=dashboard]').click()
    expect(page.locator('#page-title')).to_have_text('Sistemos suvestinė')
    expect(page.locator('#empty')).to_be_visible()
    calls=page.evaluate('window.calls')
    assert {'GET','POST','PUT','PATCH','DELETE'} <= {c['method'] for c in calls},calls
    assert not errors,errors
    print(f'UI smoke test OK; {len(calls)} imituotų HTTP užklausų, 5 metodai, mobile ir rolės.')
    browser.close()
