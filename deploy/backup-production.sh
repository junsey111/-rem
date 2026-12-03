#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
backup_dir="/opt/live-platform/backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_dir"
docker exec live-platform_mysql_1 sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --no-tablespaces billd_live' > "$backup_dir/billd_live.sql"
gzip "$backup_dir/billd_live.sql"
docker exec live-platform_revenue-mysql_1 sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --no-tablespaces live_revenue' > "$backup_dir/live_revenue.sql"
gzip "$backup_dir/live_revenue.sql"
tar -czf "$backup_dir/private-config.tgz" .env deploy/livekit.production.yaml -C /opt/live-platform/private initial-admin.json preview-user.json
chmod 600 "$backup_dir"/*
printf 'Private database and configuration backup: %s\n' "$backup_dir"
