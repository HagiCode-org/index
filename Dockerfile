# syntax=docker/dockerfile:1
# [INTRANET-ONLY] 仅内网可用: 构建时从局域网 NAS 上的 Nexus 拉 npm 包(192.168.50.148:30451),在外网或没有这台 NAS 的环境里构建会失败。
# 要在外网构建,传 --build-arg NPM_REGISTRY=https://registry.npmjs.org/ 。
#
# index(index.hagicode.com 的静态 JSON 索引站,Astro + hagilight)的 Coolify 部署镜像: pnpm + Node 构建,nginx 提供 dist。
# 没有数据目录、没有运行时环境变量,不挂载任何宿主机目录。
#
# vendor/awesome-design-md 是 git 子模块,git archive HEAD 不包含它,构建也不访问 GitHub。
# 所以构建用仓库里的快照 docker/vendor/awesome-design-md/(design-md/ 和 LICENSE,取自下面 VENDOR_SHA 对应的提交)。
# 子模块指针变化时,重做快照并同步下面的 VENDOR_SHA 默认值(两者不一致时构建失败):
#   rm -rf docker/vendor/awesome-design-md && mkdir -p docker/vendor/awesome-design-md
#   git -C vendor/awesome-design-md archive <新提交> design-md LICENSE | tar -x -C docker/vendor/awesome-design-md
#   git ls-tree HEAD vendor/awesome-design-md | awk '{print $3}' > docker/vendor/awesome-design-md/PINNED_SHA

# ---- 构建: 安装依赖,放入 vendor 快照,构建站点(含 i18n 检查和 JSON 路由校验)。
FROM node:24-bookworm-slim AS build

# npm 源。用 IP 而不是 truenas.local: 构建容器里解析不了 mDNS 名字。
# npm 和 pnpm 都读 npm_config_registry。锁文件里默认源的包不记录下载地址,换源不需要改锁文件。
ARG NPM_REGISTRY=http://192.168.50.148:30451/repository/npm-proxy/
ENV npm_config_registry=${NPM_REGISTRY}
# pnpm 12 不读 npm_config_registry 环境变量(只读 ~/.npmrc 的 registry=),否则 pnpm install 会静默走 registry.npmjs.org。
RUN printf 'registry=%s\n' "${NPM_REGISTRY}" > /root/.npmrc

# 与 package.json 的 packageManager 字段一致。
ARG PNPM_VERSION=12.16.1
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app

# 依赖层: 只复制清单文件,源码变化不会使它失效。
# pnpm 12 reads overrides / allowBuilds / minimumReleaseAgeExclude from pnpm-workspace.yaml, not package.json.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# 子模块 vendor/awesome-design-md 的固定提交(与 git ls-tree HEAD vendor/awesome-design-md 的结果相同)。
ARG VENDOR_SHA=3c8fcd2c4ff70d30964de2317a01a26b580f8db8
COPY docker/vendor/awesome-design-md/ /vendor-src/
# 快照必须是 VENDOR_SHA 对应的提交,且包含 design-md/ 下的主题 README;否则直接失败,不用一个不完整的目录继续构建。
RUN set -eu; \
    pinned="$(cat /vendor-src/PINNED_SHA)"; \
    if [ "$pinned" != "$VENDOR_SHA" ]; then \
      echo "vendor 快照是 $pinned, 但 VENDOR_SHA 是 $VENDOR_SHA; 请同步两者。" >&2; exit 1; \
    fi; \
    if [ "$(find /vendor-src/design-md -name README.md | wc -l)" -lt 1 ]; then \
      echo "vendor 快照里没有 design-md/ 主题。" >&2; exit 1; \
    fi; \
    rm -rf vendor/awesome-design-md && mkdir -p vendor/awesome-design-md && cp -a /vendor-src/. vendor/awesome-design-md/ \
    && rm -f vendor/awesome-design-md/PINNED_SHA

# 构建命令来自 package.json 的脚本名,默认 build。
ARG BUILD_SCRIPT=build
# 构建本身不联网。循环只为应付偶发失败;真正的代码错误会重试同样次数后才失败。
ARG BUILD_ATTEMPTS=3
RUN i=1; while [ "$i" -le "$BUILD_ATTEMPTS" ]; do \
      pnpm run "$BUILD_SCRIPT" && exit 0; \
      echo "build attempt $i of $BUILD_ATTEMPTS failed" >&2; \
      i=$((i + 1)); sleep 20; \
    done; \
    echo "build failed after $BUILD_ATTEMPTS attempts" >&2; exit 1

# ---- 运行: nginx 提供静态文件。
FROM nginx:alpine
# 输出目录默认 dist。
ARG DIST_DIR=dist
COPY --from=build /app/${DIST_DIR} /usr/share/nginx/html
# 目录重定向(/data -> /data/)默认写绝对地址,即 http://<容器主机名>/...;经 Coolify 的 HTTPS 代理访问时地址是错的。改为相对 Location。
# 不加 try_files: 默认配置对未知路径直接 404,不回退到 index.html(多页站点)。index 站没有 404.html,保持 nginx 默认 404。
# dist 里有 README.md(如 presets/、character-templates/);nginx 默认把 .md 当成二进制下载,这里补上 text/markdown。
RUN printf 'absolute_redirect off;\n' > /etc/nginx/conf.d/00-relative-redirect.conf \
 && printf 'types { text/markdown md; }\n' > /etc/nginx/conf.d/01-markdown-type.conf \
 && nginx -t
EXPOSE 80
