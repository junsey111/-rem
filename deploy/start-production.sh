#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export COMPOSE_HTTP_TIMEOUT=300
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1
python3 deploy/prepare-production.py
docker volume create live-platform_revenue-kafka >/dev/null
docker run --rm -v live-platform_revenue-kafka:/data busybox:1.37.0 chown -R 1000:1000 /data
docker-compose --env-file .env -p live-platform -f backend-compose.yml -f deploy/production.compose.yml -f deploy/admin.compose.yml up --build -d
docker-compose --env-file .env -p live-openim -f openim-local-compose.yml up -d
printf '%s\n' 'Production stacks started.'
