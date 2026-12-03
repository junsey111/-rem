# 现场下载选择页

纯静态页面，不需要构建框架。沿用 App 的紫色、图标和栅格布局。

- 自动识别 Android、iPhone / iPad，包含以 Mac 身份访问的 iPadOS。
- 只自动选择版本，不自动下载或强制跳转；用户可以选择下载安装或网页版。
- Android 从现有 `/version.json` 获取最新 APK，发布新版本不用修改页面。
- iOS 安装地址未配置时明确显示不可下载，网页版入口仍可使用。支持配置 App Store / TestFlight；接入现有 H5 的 WebClip 时，传入 `--ios-type webclip`，页面明确标注“桌面版”，不会当作原生 iOS 安装包展示。
- 微信、QQ 等内置浏览器显示系统浏览器打开提示；下载失败提供重试。

## 本地预览

在项目根目录运行，下例 H5 先通过 `mobile-web` 的 Vite 开发服务运行在 5173 端口：

```powershell
node scripts/download-page.cjs --serve --web-url http://localhost:5173/ --ios-url http://localhost:5173/app.mobileconfig --ios-type webclip --apk .local/releases/live-server-20261115-ui6.apk --version-code 2026111503 --version-name 0.1.0-server-20261115-ui6
```

访问 `http://localhost:8766/download/`。不传 `--apk` 时使用输出目录内已有的 `version.json`，未提供清单会显示下载不可用。

## 部署

现有公共网关同时托管 H5 时，先编译到 `/web/` 子路径，再生成下载选择页：

```powershell
./deploy/build-public-web.ps1 -PublicOrigin http://101.36.111.139 -MobileWebPath 'E:\works\直播\mobile-web'
node scripts/download-page.cjs --output .local/public-download-build --web-url /web/ --ios-url /web/app.mobileconfig --ios-type webclip
```

分别上传 `.local/public-web-build` 和 `.local/public-download-build/download` 的内容到网关静态目录下的 `web/` 与 `download/`。同步网关配置中相应的 `/web/`、`/media/` 和根目录静态资源兜底规则；保留服务器已有路由，先验证配置再平滑重载。`build-public-web.ps1` 会配置同源后端、WebClip 目标地址及 PWA 子路径。当前部署记录见 `deploy/DOWNLOAD-20261115.md`。

将网页地址替换为实际 H5 地址，输出到现有公共网关静态目录；不要将运营后台地址当成 H5 地址。

```powershell
node scripts/download-page.cjs --output third_party/billd-live/dist --web-url https://你的网页版域名/
```

这只增加 `dist/download/`，保留现有后台和 APK。公共网关配置已经包含 `/download/` 路由；上传 `dist/download/` 及更新后的 Nginx 配置后，下载页地址为 `https://你的下载域名/download/`。Nginx 配置更新需要先 `nginx -t`，再平滑重载。

如果单独部署，将以下规则加入现有 Nginx 的 `server`，其 `root` 指向上面的输出目录：

```nginx
location = /download { return 302 /download/; }
location ^~ /download/ {
    try_files $uri $uri/ =404;
    types {
        text/html html;
        text/css css;
        application/javascript js mjs;
        application/json json;
        image/png png;
    }
    add_header Cache-Control "no-cache" always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
}
```

如使用现有 H5 的苹果桌面版，加上 `--ios-url https://你的网页版域名/app.mobileconfig --ios-type webclip`。必须先确认该描述文件内的 WebClip URL 指向你的真实 H5 域名，不能使用 `live.example.com`；H5 构建前用 `WEBCLIP_URL` 配置真实地址。它只添加网页版桌面图标，不提供原生 iOS 功能。

也可以输出到 H5 的 `public` 目录后随 H5 构建部署：

```powershell
node scripts/download-page.cjs --output mobile-web/public --web-url /
```

这种情况下，H5 域名也必须提供 `/version.json` 和 `/apk/`，或通过同源代理访问更新服务。跨域清单需要更新服务显式允许该来源。

额外参数：`--manifest-url` 设置更新清单地址；`--ios-url` 设置苹果安装地址；`--ios-type` 区分 `native` / `webclip`；`--ios-label` 设置原生苹果按钮文案；`--port` 设置本地预览端口。所有部署地址集中写入生成的 `download/config.json`，只接受 HTTP(S) 地址及相对路径。

设备识别及地址校验：`node download/platform.test.mjs`。

图标来源：本项目 `app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`，保持现有品牌，不引入第三方素材。
