"""Check deployed services without payments, ledger credits, or public content."""
from pathlib import Path
import base64
import hashlib
import hmac
import json
import time
import urllib.request
import urllib.error

root = Path(__file__).resolve().parents[1]
env = dict(line.split('=', 1) for line in (root / '.env').read_text().splitlines() if '=' in line)
credentials = json.loads(Path('/opt/live-platform/private/initial-admin.json').read_text())
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def call(path, token=None, body=None, base='http://127.0.0.1:4300', expected=200):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(base + path, data=data, headers=headers)
    try:
        with opener.open(request, timeout=30) as response:
            status = response.status
            raw = response.read()
    except urllib.error.HTTPError as error:
        status, raw = error.code, error.read()
    assert status == expected, f'{path}: HTTP {status}, expected {expected}'
    result = json.loads(raw) if raw else {}
    if expected == 200 and isinstance(result, dict):
        assert result.get('code', 200) == 200, f'{path}: business code {result.get("code")}'
    return result

assert call('/healthz', base='http://127.0.0.1:24808')['status'] == 'ok'
print('PASS revenue health')
token = call('/user/login', body={'id': credentials['id'], 'password': credentials['password']})['data']
assert call('/operations/access', token)['data']['can_manage']
print('PASS admin login and permission')
routes = ['/operations/summary', '/operations/users', '/operations/moments',
    '/operations/content/announcements', '/operations/guilds', '/operations/nobles', '/operations/costumes',
    '/operations/qualification', '/operations/integrations', '/operations/finance/settings',
    '/operations/finance/withdrawals', '/operations/finance/refunds', '/operations/referrals/settings',
    '/operations/gifts', '/qualification', '/moments', '/user/announcements', '/user/notifications',
    '/guilds', '/guilds/me', '/nobles/levels', '/nobles/me', '/costumes/catalog', '/costumes/me', '/moments/tasks/today']
for route in routes:
    call(route, token)
    print('PASS ' + route, flush=True)
call('/operations/summary', expected=401)
print('PASS unauthenticated admin rejection')
session = call('/openim/session', token, body={})['data']
assert session.get('token') or session.get('im_token'), 'Missing OpenIM session token'
assert env['OPENIM_PUBLIC_API_URL'] == session['api_url']
print('PASS OpenIM account registration and session issue')
integrations = call('/operations/integrations', token)['data']
assert not integrations['payments']['enabled'] and not integrations['identity']['enabled']
print('PASS real payments and identity disabled')
def b64(value):
    return base64.urlsafe_b64encode(json.dumps(value, separators=(',', ':')).encode()).decode().rstrip('=')
now = int(time.time())
unsigned = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'iss': env['LIVEKIT_API_KEY'], 'sub': 'deployment-check', 'iat': now, 'exp': now + 60, 'video': {'roomList': True}})
signed = unsigned + '.' + base64.urlsafe_b64encode(hmac.new(env['LIVEKIT_API_SECRET'].encode(), unsigned.encode(), hashlib.sha256).digest()).decode().rstrip('=')
call('/twirp/livekit.RoomService/ListRooms', signed, body={}, base='http://127.0.0.1:7880')
print('PASS authenticated LiveKit service')
call('/twirp/livekit.RoomService/ListRooms', signed, body={}, base='http://127.0.0.1/livekit')
print('PASS authenticated LiveKit gateway')
with opener.open('http://127.0.0.1:18090/admin', timeout=15) as response:
    assert response.status == 200 and '<html' in response.read().decode().lower()
print('PASS web admin page')
assert call('/operations/access', token, base='http://127.0.0.1:18090/backend')['data']['can_manage']
print('PASS web admin backend proxy')
assert call('/operations/access', token, base='http://127.0.0.1/backend')['data']['can_manage']
print('PASS public gateway admin proxy')
call('/user/logout', token, body={})
print('Production service checks passed.')
