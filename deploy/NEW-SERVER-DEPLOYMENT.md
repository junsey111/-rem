# 新服务器部署指南

本文用于把当前项目部署到新的 Debian/Ubuntu x86_64 服务器。流程包含 Billd API、Revenue、MySQL、Redis、Kafka、SRS、LiveKit、OpenIM、Web 管理后台和公共网关。

## 重要说明

- 本文不包含密码、私钥或服务密钥。
- `third_party/`、`.tools/` 和前端 `dist/` 被 Git 忽略，单独执行 `git clone` 不会得到这些目录。
- `deploy/initialize-production.py` 默认配置为服务器 `38.76.161.32` 和域名 `xianchang.online`；部署到其他主机时，需同步替换脚本中的 `ip` 与 `public_origin`。
- 旧 APK 内置旧服务器地址。更换服务器后，必须先构建并安装一次指向新服务器的 APK。
- 支付、提现、退款、短信和实名默认关闭。接口存在不代表真实服务已启用。

## 1. 服务器和端口

建议使用 Debian 12 或 Ubuntu 22.04+，至少 4 vCPU、8 GB 内存、40 GB 可用磁盘。

云安全组和服务器防火墙放行：

| 端口 | 协议 | 用途 |
| --- | --- | --- |
| 22 | TCP | SSH |
| 80 | TCP | API、管理后台、直播播放 |
| 1935 | TCP | RTMP 推流 |
| 7881 | TCP | LiveKit TCP 媒体 |
| 7882 | UDP | LiveKit UDP 媒体 |
| 10005 | TCP | OpenIM 文件对象存储 |
| 4310 | TCP | APK 在线更新，可选 |

不要把 MySQL、Redis、Kafka、MongoDB、etcd 和内部 API 端口开放到公网。

## 2. 安装基础软件

以 root 登录新服务器：

~~~bash
apt-get update
apt-get install -y git curl ca-certificates python3 build-essential docker.io docker-compose rsync
systemctl enable --now docker
docker --version
docker-compose --version
~~~

当前 `deploy/start-production.sh` 使用 `docker-compose` 命令。如果服务器只有 `docker compose`，请安装兼容的 `docker-compose`，或统一修改脚本后再运行。

## 3. 拉取项目

将仓库地址、服务器 IP 和域名替换成实际值：

~~~bash
export REPO_URL='git@github.com:你的组织/你的仓库.git'
export SERVER_IP='38.76.161.32'
export SERVER_DOMAIN='xianchang.online'
export RELEASE_DIR="/opt/live-platform/releases/$(date +%Y%m%d)-main"

mkdir -p /opt/live-platform/releases /opt/live-platform/private
git clone "$REPO_URL" "$RELEASE_DIR"
cd "$RELEASE_DIR"
git checkout main
chmod 700 /opt/live-platform/private
~~~

私有仓库需要先在服务器配置 GitHub Deploy Key 或 SSH Key。不要把服务器私钥提交到 GitHub。

## 4. 准备上游源码

项目通过 `UPSTREAM.lock` 固定上游 commit。下面的命令会拉取锁定的上游版本，并跳过空的 `rem` 仓库：

~~~bash
mkdir -p third_party
while IFS='=' read -r name spec; do
  [ -z "$name" ] && continue
  case "$name" in \#*) continue ;; esac
  case "$spec" in *'@empty-repository') continue ;; esac
  url="${spec%@*}"
  revision="${spec##*@}"
  target="third_party/$name"
  if [ -e "$target" ]; then
    echo "skip existing $target; review it before deployment"
    continue
  fi
  git clone "$url" "$target"
  git -C "$target" checkout --detach "$revision"
done < UPSTREAM.lock
~~~

将本项目覆盖层复制到上游目录：

~~~bash
rsync -a upstream-overlays/billd-live-server/ third_party/billd-live-server/
rsync -a upstream-overlays/billd-live/ third_party/billd-live/
rsync -a upstream-overlays/live-revenue-integrity-lab/ third_party/live-revenue-integrity-lab/
~~~

生产 Docker 构建至少需要以下目录：

~~~text
third_party/billd-live-server
third_party/billd-live
third_party/live-revenue-integrity-lab
third_party/openim-server
~~~

## 5. 准备 OpenIM 和管理后台

OpenIM Compose 需要 `.tools/openim-linux/` 下的 Linux AMD64 二进制。优先从开发机上传：

~~~bash
scp -r .tools/openim-linux root@$SERVER_IP:$RELEASE_DIR/.tools/
~~~

确认下列路径存在：

~~~text
.tools/openim-linux/
third_party/openim-server/config/
~~~

构建 Web 管理后台：

~~~bash
corepack enable
corepack prepare pnpm@8 --activate
cd third_party/billd-live
pnpm install --frozen-lockfile
pnpm build
cd ../..
test -f third_party/billd-live/dist/index.html
~~~

如果 `.tools/openim-linux` 不存在，应先在有 Go 工具链的机器上运行 `scripts/build-openim-server.ps1 -IncludeSmoke`，再上传生成目录。不要用 Windows 二进制启动 Debian 容器。

## 6. 生成新服务器配置

执行前将生产初始化脚本中的服务器 IP 和域名设为当前值：

~~~bash
sed -i "s/ip = '38.76.161.32'/ip = '$SERVER_IP'/; s#public_origin = 'http://xianchang.online'#public_origin = 'http://$SERVER_DOMAIN'#" deploy/initialize-production.py
python3 deploy/initialize-production.py
chmod 600 .env deploy/livekit.production.yaml
~~~

脚本会生成随机的 JWT、数据库、OpenIM、LiveKit 和媒体鉴权密钥：

~~~text
.env
deploy/livekit.production.yaml
~~~

这两个文件不能提交到 GitHub、发到聊天或放进公开目录。

## 7. 启动生产服务

~~~bash
sh deploy/start-production.sh
docker-compose -p live-platform ps
docker-compose -p live-openim ps
python3 deploy/status-production.py
~~~

首次启动会构建 Billd、Revenue 镜像并拉取依赖镜像，可能需要较长时间。服务没有健康前不要创建管理员。

## 8. 创建管理员账号

管理员脚本需要复制到 Billd 容器中执行：

~~~bash
BILLD_CID="$(docker-compose -p live-platform \
  -f backend-compose.yml \
  -f deploy/production.compose.yml \
  -f deploy/admin.compose.yml ps -q billd-live-server)"
test -n "$BILLD_CID"

docker cp deploy/bootstrap-admin.cjs "$BILLD_CID:/tmp/bootstrap-admin.cjs"
docker exec "$BILLD_CID" node /tmp/bootstrap-admin.cjs
docker cp "$BILLD_CID:/var/lib/billd/initial-admin.json" \
  /opt/live-platform/private/initial-admin.json
chmod 600 /opt/live-platform/private/initial-admin.json
~~~

管理员账号默认拥有 `SUPER_ADMIN` 权限。凭据只从服务器的 `/opt/live-platform/private/initial-admin.json` 读取，不要提交或公开。

如需创建普通体验账号：

~~~bash
docker cp deploy/bootstrap-preview-user.cjs "$BILLD_CID:/tmp/bootstrap-preview-user.cjs"
docker exec "$BILLD_CID" node /tmp/bootstrap-preview-user.cjs
docker cp "$BILLD_CID:/var/lib/billd/preview-user.json" \
  /opt/live-platform/private/preview-user.json
chmod 600 /opt/live-platform/private/preview-user.json
~~~

## 9. 验证部署

~~~bash
python3 deploy/check-production.py
~~~

验证通过后，访问地址为：

~~~text
主站/API：          http://SERVER_IP/
Web 管理后台：      http://SERVER_IP/admin
OpenIM API：        http://SERVER_IP/im-api
OpenIM WebSocket：  ws://SERVER_IP/im-ws
LiveKit：           ws://SERVER_IP/livekit
RTMP 推流：         rtmp://SERVER_IP:1935
HLS 播放：          http://SERVER_IP/live/<房间号>.m3u8
~~~

## 10. 迁移旧服务器数据

旧服务器先执行：

~~~bash
sh deploy/backup-production.sh
~~~

把备份目录安全复制到新服务器：

~~~bash
scp -r root@旧服务器:/opt/live-platform/backups/备份时间目录 \
  /opt/live-platform/backups/
~~~

不要直接恢复旧 `.env` 或旧 `deploy/livekit.production.yaml`，因为它们包含旧地址和旧密钥。新服务器应保留新生成的配置。

恢复数据库前停止业务容器，并确认备份来源和数据库版本：

~~~bash
docker-compose -p live-platform stop billd-live-server revenue-api \
  revenue-outbox-relay revenue-leaderboard-projector

gunzip -c /opt/live-platform/backups/备份时间目录/billd_live.sql.gz \
  | docker exec -i live-platform_mysql_1 sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot billd_live'

gunzip -c /opt/live-platform/backups/备份时间目录/live_revenue.sql.gz \
  | docker exec -i live-platform_revenue-mysql_1 sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot live_revenue'

sh deploy/start-production.sh
python3 deploy/check-production.py
~~~

钱包、充值、提现、退款、用户会话和聊天数据属于生产数据。恢复前先保留第二份备份，并在低流量窗口核对账务。

## 11. 为新服务器构建 APK

旧 APK 内置旧服务器地址。Windows 开发机执行：

~~~powershell
$serverHost = 'xianchang.online'
& .tools\gradle-8.10.2\bin\gradle.bat :app:assembleDebug `
  "-PbackendHost=$serverHost" `
  "-PbilldApiUrl=http://$serverHost" `
  "-PsrsPlaybackUrl=http://$serverHost" `
  "-PlivekitUrl=ws://$serverHost/livekit" `
  "-PopenImApiUrl=http://$serverHost/im-api" `
  "-PopenImWsUrl=ws://$serverHost/im-ws" `
  "-PupdateUrl=http://$serverHost/version.json" `
  '-PappVersionCode=2026112402' `
  '-PappVersionName=0.1.0-server-20261124-2'
~~~

APK 输出：

~~~text
app/build/outputs/apk/debug/app-debug.apk
~~~

当前命令生成调试签名包。正式发布应使用稳定的 release keystore；新旧 APK 必须使用同一签名才能覆盖安装。

## 12. 部署在线更新

公共网关会从 `third_party/billd-live/dist` 提供 `/version.json` 和 `/apk/`。

在 Windows 开发机生成更新清单：

~~~powershell
$versionCode = 2026111501
$versionName = '0.1.0-server-20261115'
$apkName = "live-server-$versionCode.apk"
$dist = 'third_party/billd-live/dist'
New-Item -ItemType Directory -Force "$dist/apk" | Out-Null
Copy-Item 'app/build/outputs/apk/debug/app-debug.apk' "$dist/apk/$apkName" -Force
$sha256 = (Get-FileHash "$dist/apk/$apkName" -Algorithm SHA256).Hash.ToLower()
@{
  versionCode = $versionCode
  versionName = $versionName
  apkUrl = "/apk/$apkName"
  sha256 = $sha256
} | ConvertTo-Json -Compress | Set-Content "$dist/version.json" -Encoding utf8
~~~

同步到新服务器：

~~~bash
rsync -av third_party/billd-live/dist/version.json \
  root@$SERVER_IP:$RELEASE_DIR/third_party/billd-live/dist/version.json
rsync -av third_party/billd-live/dist/apk/ \
  root@$SERVER_IP:$RELEASE_DIR/third_party/billd-live/dist/apk/
~~~

验证：

~~~bash
curl -i "http://$SERVER_IP:4310/version.json"
curl -I "http://$SERVER_IP:4310/apk/$apkName"
~~~

`versionCode` 必须大于设备当前版本，SHA-256 必须和 APK 文件一致。Android 首次安装更新可能要求允许当前应用安装未知来源应用。

## 13. 日常更新和备份

~~~bash
cd "$RELEASE_DIR"
sh deploy/backup-production.sh
git fetch origin
git checkout main
git pull --ff-only origin main
sh deploy/start-production.sh
python3 deploy/check-production.py
python3 deploy/status-production.py
~~~

不要执行 `docker volume prune` 或删除项目卷。卷中保存数据库、聊天、媒体、Redis 和 Kafka 数据。

## 14. 常见问题

### `/admin` 空白

确认 `third_party/billd-live/dist/index.html` 存在，然后重新构建并重建网关：

~~~bash
cd third_party/billd-live
pnpm install --frozen-lockfile
pnpm build
cd ../..
docker-compose -p live-platform \
  -f backend-compose.yml -f deploy/production.compose.yml \
  -f deploy/admin.compose.yml up -d --force-recreate public-gateway admin-web
~~~

### App 仍连接旧服务器

重新构建 APK，并确认 `backendHost`、`updateHost`、`livekitUrl`、`openImApiUrl` 和 `openImWsUrl` 都使用新 IP。旧 APK 无法通过新服务器修改自身内置地址。

### 开播推流失败

检查云安全组 TCP `1935` 和 SRS：

~~~bash
docker-compose -p live-platform ps srs
docker logs --tail 200 live-platform_srs_1
~~~

### 私信或图片发送失败

检查 TCP `10005`、OpenIM API、MinIO 和 WebSocket：

~~~bash
docker-compose -p live-openim ps
docker logs --tail 200 live-openim_im-api_1
docker logs --tail 200 live-openim_im-gateway_1
~~~

### LiveKit 有信令但没有声音或画面

检查 TCP `7881`、UDP `7882` 的云安全组和服务器防火墙，并确认 `deploy/livekit.production.yaml` 的 `node_ip` 是新服务器公网 IP。信令成功不能证明媒体端口可用。
