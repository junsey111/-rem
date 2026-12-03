"""Create private server settings once, without printing secret values."""
import os
import pathlib
import secrets
import json

root = pathlib.Path(__file__).resolve().parents[1]
os.umask(0o077)
env_path = root / '.env'
if env_path.exists():
    raise SystemExit('Existing .env preserved; edit it explicitly instead of regenerating secrets.')
ip = '38.76.161.32'
public_origin = 'http://xianchang.online'
websocket_origin = public_origin.replace('https:', 'wss:').replace('http:', 'ws:')
values = {name: secrets.token_hex(32) for name in [
    'JWT_SECRET', 'INTERNAL_SERVICE_KEY', 'PAYMENT_WEBHOOK_SECRET', 'MEDIA_AUTH_KEY',
    'LIVEKIT_API_SECRET', 'OPENIM_SECRET', 'OPENIM_CALLBACK_SECRET', 'PHONE_HASH_SECRET',
    'BILLD_MYSQL_PASSWORD', 'BILLD_MYSQL_ROOT_PASSWORD', 'REVENUE_MYSQL_ROOT_PASSWORD',
    'OPENIM_MONGO_PASSWORD', 'OPENIM_REDIS_PASSWORD', 'OPENIM_MINIO_PASSWORD',
]}
values.update({
    'LIVEKIT_API_KEY': 'live_' + secrets.token_hex(8),
    'PUBLIC_BASE_URL': public_origin,
    'LIVEKIT_URL': f'{websocket_origin}/livekit',
    'OPENIM_PUBLIC_API_URL': f'{public_origin}/im-api',
    'OPENIM_WS_URL': f'{websocket_origin}/im-ws',
    'OPENIM_EXTERNAL_HOST': ip,
    'BILLD_MYSQL_PORT': '127.0.0.1:3306',
    'BILLD_REDIS_PORT': '127.0.0.1:6379',
    'DB_SYNC_MODE': '2', 'SMS_ENABLED': 'false', 'REFERRALS_ENABLED': 'false',
    'ADMIN_WEB_PORT': '18090',
})
env_path.write_text(''.join(f'{k}={v}\n' for k, v in values.items()))
livekit = root / 'deploy/livekit.production.yaml'
livekit.write_text(f'''port: 7880
bind_addresses: [0.0.0.0]
rtc:
  tcp_port: 7881
  udp_port: 7882
  node_ip: {ip}
  use_external_ip: false
keys:
  {values['LIVEKIT_API_KEY']}: {values['LIVEKIT_API_SECRET']}
logging:
  level: info
''')
print('Created private production .env and LiveKit configuration.')
