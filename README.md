# HagiCode Index

[![last commit](https://img.shields.io/github/last-commit/HagiCode-org/index)](https://github.com/HagiCode-org/index/commits/main)
[![website](https://img.shields.io/website?url=https%3A%2F%2Findex.hagicode.com&label=website)](https://index.hagicode.com)

这是 `https://index.hagicode.com` 的 HagiCode 门户与数据站点。访客可以在这里找到 HagiCode 各个站点、查看数据页以及 HagiCode Server 与 HagiCode Desktop 的版本历史；开发者和外部程序可以读取它发布的公开 JSON 资产。

## 站点能力

- 根路由 `/` 是 HagiCode 站点导航门户，集中展示主站、文档、Builder、Soul 与数据镜像入口。
- `/data/` 是人类可读的数据页，展示 catalog 卡片、about 镜像与原始 JSON 动作。
- `/server/history/` 与 `/desktop/history/` 分别是 `HagiCode Server` 与 `HagiCode Desktop` 的版本历史页。
- 托管公开 JSON 索引与静态资源，路由保持稳定。不提供服务端 API。
- `/promoto` 是独立的数据审核页，不是第二份站点级推广卡片。

## 公开 JSON 资产

`/index-catalog.json` 是公开 JSON 资产目录，供程序发现和核对。下表是站点发布的公开 JSON 路由，其中 `/legal-documents.json`、`/live-broadcast.json`、`/tips-<locale>.json` 和目录自身未列入该目录。这些 URL 保持稳定。

| 路由 | 内容 |
| --- | --- |
| `/index-catalog.json` | 公开 JSON 资产目录 |
| `/server/index.json` | HagiCode Server 包索引 |
| `/desktop/index.json` | HagiCode Desktop 包索引 |
| `/mac/index.json` | HagiCode macOS 整合包索引（由 `mac_packer` 发布，发布前为空） |
| `/presets/index.json` | Claude Code 提供商预设与入口索引 |
| `/agent-templates/index.json` | SOUL 模板目录 |
| `/character-templates/index.json` | 角色模板目录，兼容 curated 与 universal 两种应用模式 |
| `/secondary-professions/index.json` | 系统默认副职业目录 |
| `/about.json` | HagiCode 对外联系渠道、社区入口与二维码资源 |
| `/design.json` | awesome-design-md 主题目录、README 截图预览与上游文档链接 |
| `/steam/index.json` | HagiCode 本体与 DLC 的共享数据集 |
| `/promote.json` | 跨站点复用的促销启停数据 |
| `/promote_content.json` | 10 种语言的促销标题、描述与跳转链接，见下文图片 fallback 链 |
| `/legal-documents.json` | 法律文档目录，供 HagiCode Desktop 读取，契约见 `docs/legal-documents-contract.md` |
| `/live-broadcast.json` | 直播时间安排与时区信息 |
| `/tips-<locale>.json` | 10 种语言的提示文案（如 `/tips-zh-CN.json`） |

## /promote_content.json 图片 fallback 链

每条推广内容的 `image` 多出一个附加字段 `sources`，列出同一张图的多种格式，按客户端应优先尝试的顺序排列：

1. AVIF（`image/avif`）
2. WebP（`image/webp`）
3. 原图（与 `image.src`、`image.format`、`image.width`、`image.height` 完全相同，始终是最后一项）

下面是一条条目的结构示意（路径为占位符，实际 hash 以构建产物为准）：

```json
"image": {
  "src": "/_astro/awesome.ABC123.png",
  "width": 1280,
  "height": 720,
  "format": "png",
  "alt": "...",
  "sources": [
    { "format": "avif", "type": "image/avif", "src": "/_astro/awesome.DEF456.avif", "width": 1280, "height": 720 },
    { "format": "webp", "type": "image/webp", "src": "/_astro/awesome.GHI789.webp", "width": 1280, "height": 720 },
    { "format": "png", "type": "image/png", "src": "/_astro/awesome.ABC123.png", "width": 1280, "height": 720 }
  ]
}
```

- 客户端规则：按 `sources` 的顺序逐项检查，取第一个自己能解码的 `type`，请求它的 `src`。原图即使在 AVIF/WebP 可用时也保留在最后一项，作为最后的回退。
- 路径解析：`src` 是根相对路径（以 `/_astro/` 开头），必须相对于提供该 JSON 的源站 `https://index.hagicode.com` 解析，例如 `new URL(src, 'https://index.hagicode.com')`。不要把它直接当作当前页面域名下的路径使用。
- 兼容性：`image.sources` 是附加字段。`id`、`title`、`description`、`cta`、`link`、`targetPlatform`，以及 `image` 中原有的 `src`、`width`、`height`、`format`、`alt` 均不变。
- Steam 数据（`/steam/index.json`）不包含 `sources`。

## 版本历史页面

版本历史页只依赖仓库内静态 JSON，不会在运行时发起额外请求。

- `HagiCode Server`：`/server/history/`，数据来自 `/server/index.json`
- `HagiCode Desktop`：`/desktop/history/`，数据来自 `/desktop/index.json`
- 首页 package 卡片通过 `historyPagePath` 暴露可访问入口，同时继续保留原始 JSON 链接。

历史页的展示规则：

- `Server` 历史页当前只展示带可下载地址的 `.zip` 文件；其他产物通过版本级 `原始 JSON` 追溯。
- `Desktop` 历史页继续展示全部已知文件。
- 每个版本页块会完整暴露该版本的全部已知文件，而不是只展示单一主要资源。
- 若单个文件含 `downloadSources[]`，历史页会在同一文件行渲染多个来源按钮；`fileCount` 与 `downloadableFileCount` 仍按文件而非来源计数。
- 当前内置来源标签：`official` → `官网下载`，`github-release` → `GitHub Release`。
- 缺少发布日期时显示 `发布日期未知`。
- 文件缺少下载入口时仍会显示该条目，并以不可下载状态呈现；版本分组继续保留 `原始 JSON` 兜底动作。
- 当前页面不做运行时筛选、折叠或搜索。

## 目录清单模型

`/index-catalog.json` 的每个条目至少包含：

- `id`
- `title`
- `description`
- `path`
- `category`
- `sourceRepo`
- `lastUpdated`
- `status`

可选字段：

- `readmePath`
- `sourceUrl`
- `historyPagePath`

其中：

- `historyPagePath` 当前固定用于 `server-packages` → `/server/history/`、`desktop-packages` → `/desktop/history/`

## 开发与测试

环境要求 Node.js 24 及以上。pnpm 版本由 `package.json` 的 `packageManager` 固定，先执行一次 `corepack enable`。

```bash
pnpm install
git submodule update --init --recursive   # build / test / validate 需要 vendor/awesome-design-md
pnpm run dev          # 本地开发服务，监听 ${PORT_INDEX:-31266}
pnpm run build        # 生成 dist/ 静态产物并校验 JSON 路由
pnpm test             # 基于 .astro-test 构建运行 tests/ 下的 node --test 套件
pnpm run validate     # 构建到 .astro-validate/ 并校验已发布 JSON
pnpm run i18n:check   # 检查本地化资源
pnpm run typecheck    # astro check
pnpm run check:registry  # 检查 lockfile 与追踪文件中没有镜像地址(CI 同样运行)
```

## 目录

- `src/pages/`：Astro 路由，包括 JSON 路由、数据页与版本历史页
- `src/data/public/`：已发布 JSON 的源文件，例如 `index-catalog.json`
- `src/i18n/`：本地化源文件与元数据
- `scripts/`：JSON 压缩、校验与生成脚本
- `tests/`：`node --test` 测试套件
- `docs/`：已发布文件的契约文档
- `vendor/awesome-design-md`：git 子模块，`/design.json` 主题目录的上游来源
- `Dockerfile` 与 `docker/`：Coolify 部署镜像（pnpm 构建，nginx 提供 `dist/`）

## 许可证

本仓库未附带 LICENSE 文件，`package.json` 标记为 `private`，未声明许可证。
