#!/bin/sh
set -eu

# 若运行时传入 WEBCLIP_URL（如 https://m.yourdomain.com/?source=webclip），动态刷新描述文件中的入口网址
TARGET_URL="${WEBCLIP_URL:-}"
if [ -n "$TARGET_URL" ] && [ -f /usr/share/nginx/html/app.mobileconfig ]; then
  ESCAPED_URL=$(printf '%s' "$TARGET_URL" | sed 's/[&/\]/\\&/g')
  sed -i "s|https://live.example.com/?source=webclip|$ESCAPED_URL|g" /usr/share/nginx/html/app.mobileconfig
fi

exec nginx -g "daemon off;"
