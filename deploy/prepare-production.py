"""Prepare a reproducible production migration set without modifying upstream SQL."""
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parents[1]
source = root / 'third_party/live-revenue-integrity-lab/migrations'
target = root / '.tools/revenue-migrations'
target.mkdir(parents=True, exist_ok=True)
renames = {
    '00022_operations_commerce_indexes.sql': '00033_operations_commerce_indexes.sql',
    '00025_profile_gender.sql': '00034_profile_gender.sql',
    '00026_task_rewards.sql': '00035_task_rewards.sql',
    '00027_creator_supporter_index.sql': '00036_creator_supporter_index.sql',
    '00028_social_catalog_purchases.sql': '00037_social_catalog_purchases.sql',
    '00029_user_discovery_preferences.sql': '00038_user_discovery_preferences.sql',
    '00030_user_birth_date.sql': '00039_user_birth_date.sql',
    '00031_task_gift_progress_index.sql': '00040_task_gift_progress_index.sql',
    '00032_task_live_progress_index.sql': '00041_task_live_progress_index.sql',
}
for path in source.glob('*.sql'):
    sql = path.read_text(encoding='utf-8')
    if path.name == '00025_profile_gender.sql':
        sql = "-- +goose Up\nALTER TABLE users MODIFY COLUMN gender ENUM('MALE','FEMALE','UNSPECIFIED') NULL;\n\n-- +goose Down\nALTER TABLE users MODIFY COLUMN gender ENUM('MALE','FEMALE') NULL;\n"
    if path.name in ('00026_task_rewards.sql', '00028_social_catalog_purchases.sql'):
        # Both branches extended the same enum. Preserve the already deployed
        # call and administrator transaction kinds in Up and Down migrations.
        def keep_existing(match):
            values = re.findall(r"'([^']+)'", match.group(1))
            for value in ('DM_VIDEO_CALL', 'ADMIN_ADJUST'):
                if value not in values:
                    values.append(value)
            return 'MODIFY tx_type ENUM(' + ','.join(repr(value) for value in values) + ')'
        sql = re.sub(r'MODIFY tx_type ENUM\((.*?)\)', keep_existing, sql, flags=re.S)
    (target / renames.get(path.name, path.name)).write_text(sql, encoding='utf-8')
versions = [int(path.name.split('_')[0]) for path in target.glob('*.sql')]
if len(versions) != len(set(versions)):
    raise SystemExit('Duplicate migration version remains; refusing deployment.')
(target / 'manifest.json').write_text(json.dumps(renames, indent=2))

# Compose 1.x requires a literal dollar to be escaped in all string values.
compose = root / 'backend-compose.yml'
compose.write_text(compose.read_text().replace('^MEDIA_AUTH_KEY$', '^MEDIA_AUTH_KEY$$'))
openim = root / 'openim-local-compose.yml'
openim.write_text(openim.read_text()
    .replace('name: live-revenue-private', 'name: live_revenue_private')
    .replace('networks: [openim, revenue]', 'networks: [openim, revenue, live_backend]')
    .replace('IMENV_WEBHOOKS_BEFORESENDSINGLEMSG_FAILED_CONTINUE', 'IMENV_WEBHOOKS_BEFORESENDSINGLEMSG_FAILEDCONTINUE'))
workspace = root / 'third_party/billd-live-server/pnpm-workspace.yaml'
if 'sharp: true' not in workspace.read_text():
    workspace.write_text(workspace.read_text().rstrip() + '\n  sharp: true\n')
print(f'Prepared {len(versions)} unique revenue migrations and production compatibility settings.')
