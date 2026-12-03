"""Naršyklės sesijos regresinis testas su imituotu API.
CHROMIUM_PATH=/usr/bin/chromium python tests/session_ui.py
"""
import base64
import json
import os
import time
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'frontend'
KEY = 'server_monitoring_session'
current = {'access': '', 'refresh': '', 'number': 0, 'refreshes': 0, 'reject_access': False}

def pair():
    current['number'] += 1
    n = current['number']
    claims = {'sub': 'tester', 'role': 'user', 'exp': int(time.time()) + 900, 'jti': str(n)}
    token = 'x.' + base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=') + '.x'
    current.update(access=token, refresh=f'refresh-{n}', reject_access=False)
    return {'access_token': token, 'refresh_token': current['refresh'], 'access_expires_in': 900}

def handle(route):
    path = urlsplit(route.request.url).path
    def reply(data, status=200):
        route.fulfill(status=status, content_type='application/json', body='' if status == 204 else json.dumps(data))
    if path == '/api/login':
        return reply(pair())
    if path == '/api/refresh':
        if route.request.post_data_json['refresh_token'] != current['refresh'] or not current['refresh']:
            return reply({'error': 'Invalid refresh'}, 401)
        current['refreshes'] += 1
        return reply(pair())
    if path == '/api/logout':
        assert route.request.post_data_json['refresh_token'] == current['refresh']
        current.update(access='', refresh='')
        return reply(None, 204)
    if path.startswith('/api/'):
        if current['reject_access'] or not current['access'] or route.request.headers.get('authorization') != 'Bearer ' + current['access']:
            return reply({'error': 'Invalid access'}, 401)
        return reply({'data': [], 'pagination': {'page': 1, 'total_pages': 0, 'total_items': 0}, '_links': {'previous': None, 'next': None}})
    file = ROOT / ('index.html' if path == '/' or path == '/users' or path == '/dashboard' or path.startswith('/users/') else path.lstrip('/'))
    if file.is_file():
        return route.fulfill(path=file)
    route.fulfill(status=404, body='Not found')

with sync_playwright() as pw:
    options = {'headless': True, 'args': ['--no-sandbox']}
    if os.environ.get('CHROMIUM_PATH'):
        options['executable_path'] = os.environ['CHROMIUM_PATH']
    browser = pw.chromium.launch(**options)
    context = browser.new_context()
    context.route('http://127.0.0.1:8765/**', handle)
    context.route('https://fonts.googleapis.com/**', lambda route: route.abort())
    errors = []
    def new_page():
        p = context.new_page()
        p.on('pageerror', lambda error: errors.append(str(error)))
        return p
    page = new_page()
    def stored():
        cookie = next((c for c in context.cookies() if c['name'] == KEY), None)
        if cookie is None:
            return None
        assert cookie['expires'] > time.time() and cookie['sameSite'] == 'Strict'
        return json.loads(unquote(cookie['value']))
    def login():
        page.locator('#login-form [name=username]').fill('tester')
        page.locator('#login-form [name=password]').fill('password')
        page.locator('#login-form button[type=submit]').click()
        expect(page.locator('#empty')).to_be_visible()
    page.goto('http://127.0.0.1:8765/')
    login()
    first = stored()
    assert first['refresh_token'] == current['refresh']
    page.reload()
    expect(page.locator('#empty')).to_be_visible()
    expect(page.locator('#login-form')).to_be_hidden()
    assert stored() == first and current['refreshes'] == 0
    # Uždaryti kortelę ir atidaryti naują, tada atkurti cookies naujoje naršyklės sesijoje.
    page.close()
    page = new_page()
    page.goto('http://127.0.0.1:8765/')
    expect(page.locator('#empty')).to_be_visible()
    assert stored() == first
    persisted = context.storage_state()
    context.close()
    browser.close()
    browser = pw.chromium.launch(**options)
    context = browser.new_context(storage_state=persisted)
    context.route('http://127.0.0.1:8765/**', handle)
    context.route('https://fonts.googleapis.com/**', lambda route: route.abort())
    page = new_page()
    page.goto('http://127.0.0.1:8765/')
    expect(page.locator('#empty')).to_be_visible()
    assert stored() == first
    current['reject_access'] = True
    page.reload()
    expect(page.locator('#empty')).to_be_visible()
    assert current['refreshes'] == 1 and stored()['refresh_token'] != first['refresh_token']
    page.reload()
    expect(page.locator('#empty')).to_be_visible()
    assert current['refreshes'] == 1
    page.locator('#refresh-token').click()
    expect(page.locator('#notice')).to_contain_text('atnaujinta')
    assert current['refreshes'] == 2 and stored()['refresh_token'] == current['refresh']
    page.locator('#logout').click()
    expect(page.locator('#login-form')).to_be_visible()
    assert stored() is None
    page.reload()
    expect(page.locator('#login-form')).to_be_visible()
    login()
    current.update(access='', refresh='', reject_access=True)
    page.reload()
    expect(page.locator('#login-form')).to_be_visible()
    assert stored() is None
    assert not errors, errors
    print('Sesijos testas OK: F5, nauja kortelė, naršyklės atkūrimas, 401 → refresh, rotacija, logout ir atšaukta sesija.')
    browser.close()
