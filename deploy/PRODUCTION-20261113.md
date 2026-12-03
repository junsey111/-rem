# 101.36.111.139 deployment

Source: main `10d667a5d8a20761b89bca99d29af19fc8c90ee4`, pinned upstream sources and tracked overlays. This deployment also includes the daily-task timestamp fix and production configuration files in this directory. Uncommitted upstream files from developer checkouts were not deployed.

Server release: `/opt/live-platform/releases/20261113-main`.

Public endpoints:

- Android/API: `http://101.36.111.139`
- Administration: `http://101.36.111.139/admin`
- OpenIM API: `http://101.36.111.139/im-api`
- OpenIM WebSocket: `ws://101.36.111.139/im-ws`
- LiveKit signaling: `ws://101.36.111.139/livekit`
- Authenticated SRS playback: `http://101.36.111.139/live/<room>.m3u8`
- SRS publish: `rtmp://101.36.111.139:1935`

Private configuration is stored in the server release `.env` and `deploy/livekit.production.yaml`. Generated administrator and ordinary preview credentials are in `/opt/live-platform/private/`. Local copies are in the git-ignored `.local/production-admin.json` and `.local/production-preview-user.json`. Passwords and private configuration must not be committed.

## Verified

- Billd, Revenue, MySQL, Redis and Kafka health checks passed. OpenIM's twelve services run, and SRS, media gateway and LiveKit are up.
- Revenue migrations applied successfully: 39 migrations, excluding demo seed. The production mapping in `.tools/revenue-migrations/manifest.json` resolves conflicting numbers and preserves wallet transaction enum values from merged branches. This preparation targets the fresh deployment database; do not use it as an in-place upgrade of an unrelated existing database.
- Administrator login, authorization, 26 business read endpoints, unauthenticated rejection, OpenIM session issuance, authenticated LiveKit RPC, and both administrator reverse proxies passed `python3 deploy/check-production.py` on the server.
- Ordinary preview user logged in from the local computer over the public API. Profile, daily progress, guild, costumes and qualification endpoints responded successfully.
- OpenIM authenticated user lookup and authenticated WebSocket upgrade passed over the public 80 port.
- Public administrator HTML and all 51 referenced assets responded successfully, including expected JavaScript content types.
- Public `/admin` is explicitly routed to the `admin-web` container; its response carries `X-Live-Admin: admin-web`. The rebuilt frontend uses the current `upstream-overlays/billd-live` admin route and contains the `现场运营后台` and `/backend/operations` markers. Public administrator login plus `/backend/operations/access` authorization passed after the rebuild.
- Billd, Revenue API and OpenIM API restart counts were zero after final verification. Billd schema sync is set to mode 3 after first initialization.
- Private MySQL dumps and configuration backup: `/opt/live-platform/backups/20261113T155720Z`. This is an initial deployment backup, not an automatically scheduled disaster recovery system.

## Android artifact

The Android debug build is signed with the existing local Android debug certificate and requires Android 8 or later. No administrator credential, server private key or service secret is compiled into it.

- File: `.local/releases/live-server-20261113.apk`
- Application: `cn.liveroom.app`
- Version: `0.1.0-server-20261113`, code `2026111302`
- Size: 240574335 bytes
- SHA-256: `67b0d5299c6f39859d27ff0b0cc0eaaef3315a48d005a0c539c548d3d36fc9bb`
- Build: `powershell -ExecutionPolicy Bypass -File deploy/build-production-apk.ps1`
- Validation: Gradle `assembleDebug` succeeded; `apksigner verify` and `aapt dump badging` passed. Generated BuildConfig points to the public server and 80-port API, chat, signaling and playback entry points.

## Remaining network/integration limits

Only SSH and public HTTP were confirmed reachable externally. Requests to the original high HTTP ports did not arrive at the server during packet capture. Cloud firewall/security-group configuration must allow inbound TCP 1935 (RTMP), TCP 7881 and UDP 7882 (LiveKit media), and TCP 10005 (OpenIM object storage). Server firewall rules accept traffic, and the corresponding services listen on the host. Successful authenticated signaling does not prove that phone-to-phone media transport works.

No Android device was connected during final verification. On-device login, camera/microphone, media publishing, playback, file sending and two-device calls still require device verification. Real payments, disbursements, identity verification, SMS and FCM remain disabled/unconfigured. No domain or HTTPS certificate was supplied. The optional development update endpoint at port 4310 is not deployed; use the provided APK for this build.

## Operations

The server uses `docker-compose` 1.29.2, not the `docker compose` subcommand. Docker services and persistent volumes provide restart and data persistence. There is a 4 GiB swapfile and LiveKit UDP buffer sysctl configuration.

From the server release directory:

```sh
python3 deploy/status-production.py
python3 deploy/check-production.py
sh deploy/backup-production.sh
```

`status-production.py` redacts deployment secrets and JWT strings from the short logs it prints. Avoid sharing unfiltered OpenIM logs. To inspect one service, pass its container name as an argument.

`start-production.sh` prepares deployment compatibility settings and starts both stacks. It assumes the pinned upstream sources, built admin web assets, and `.tools/openim-linux` executables are already present. The upstream OpenIM entrypoints are compiled as the shared launcher in `deploy/openim-launcher/main.go`, with service names linked to the resulting executable. It does not download or reconstruct those artifacts automatically.
