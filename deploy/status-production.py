"""Print container state and short logs with deployment secrets redacted."""
from pathlib import Path
import json
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
secrets = []
for line in (root / '.env').read_text().splitlines():
    if '=' in line:
        key, value = line.split('=', 1)
        if re.search(r'SECRET|PASSWORD|AUTH_KEY|API_KEY', key) and value:
            secrets.append(value)
def redact(text):
    for secret in secrets:
        text = text.replace(secret, '[redacted]')
    text = re.sub(r'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', '[redacted JWT]', text)
    return text

containers = subprocess.check_output(['docker', 'ps', '-a', '--format', '{{.Names}}\t{{.Status}}'], text=True)
print(containers)
for name in sys.argv[1:]:
    result = subprocess.run(['docker', 'logs', '--tail', '18', name], capture_output=True, text=True)
    print(name + ':\n' + redact(result.stdout + result.stderr))
