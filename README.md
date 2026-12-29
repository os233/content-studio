# Content Studio · 内容创作与排期系统

面向自媒体与内容运营的极简本地工作台：在一个界面里完成 **选题灵感收集 → 制作状态推进 → 发布排期 → 流量复盘**。代码完整、单命令启动，所有编辑、拖拽、新建与流量数据都会真实写入本地 SQLite。

- 技术栈：Next.js 15（App Router）+ TypeScript + Tailwind CSS
- 图表与图标：Recharts + lucide-react
- 拖拽：@hello-pangea/dnd
- 数据库：本地 SQLite（better-sqlite3），无需安装任何数据库服务
- 首次启动自动建表、执行迁移并写入 8 条示例内容（覆盖 5 个平台、5 种状态，其中 4 条已发布内容带流量数据）

## 快速开始

环境要求：**Node.js ≥ 22**（better-sqlite3 13 要求），npm ≥ 10。

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:3000>（会自动跳转到 `/pipeline`）。首次启动时自动创建 `data/content-studio.db` 并写入示例数据。

生产模式：

```bash
npm run build
npm run start
```

其他说明：

- 修改端口：`npm run dev -- -p 3001` / `npm run start -- -p 3001`。
- 自定义数据库位置：设置环境变量 `DATABASE_PATH=/your/path/content-studio.db`。
- 重置演示数据：停止服务后删除 `data/content-studio.db`（连同 `-wal`、`-shm` 文件），再次启动即可重新初始化。
- 本项目为单机单用户工作台，默认不带登录。开发和生产启动命令均仅监听 IPv4 本地回环地址（127.0.0.1）；不要将未鉴权的服务直接暴露给局域网或公网。如需远程访问，请先配置可靠的访问控制、HTTPS 和防火墙。公开 GitHub 源码不代表公开运行中的服务或本地数据库。

## 页面与功能

| 路由 | 视图 | 已实现的核心交互 |
| --- | --- | --- |
| `/pipeline` | 选题与制作看板 | 顶部「快速记灵感」回车直接写入 `idea` 列；平台筛选；5 列看板（灵感池 / 撰写中 / 剪辑制作 / 待发布 / 已发布）；整卡拖拽推进状态并落库；点击卡片打开右侧抽屉编辑标题、平台、状态、标签、排期日期与 Markdown 脚本/提纲；支持删除与列内新建 |
| `/calendar` | 发布日历 | 标准月视图（周一首日、固定 6 行），支持上月 / 下月 / 回到今天；带 `scheduled_date` 的内容按平台色标显示在对应日期；点击卡片打开编辑抽屉；点击空白日期（或回车）自动带入该日期新建排期；小屏横向滚动 |
| `/analytics` | 流量复盘 | 4 张 KPI 卡片（累计发布篇数、总阅读/播放量、总互动数、平均单篇播放量）；播放量走势面积图；平台内容数量 vs 平均播放对比柱状图；底部已发布内容数据录入表，支持行内编辑、单行保存 / Enter 保存 / 全部保存，保存后 KPI 与图表立即刷新 |

UI 采用暖白纸张底色、克制描边与低饱和阴影的 Notion / Craft 风格；5 个平台各有独立徽章配色，桌面端为左侧细导航栏，移动端自动切换为顶部品牌栏 + 底部标签导航。

## 目录结构

```text
content-studio/
├─ app/
│  ├─ (workspace)/
│  │  ├─ layout.tsx              # 侧边栏 + Toast 容器
│  │  ├─ pipeline/page.tsx       # 选题看板页
│  │  ├─ calendar/page.tsx       # 发布日历页
│  │  └─ analytics/page.tsx      # 流量复盘页
│  ├─ api/
│  │  ├─ contents/route.ts                 # GET 列表 / POST 新建
│  │  ├─ contents/[id]/route.ts            # PATCH 更新 / DELETE 删除
│  │  ├─ contents/[id]/metrics/route.ts    # PUT UPSERT 流量数据
│  │  └─ analytics/route.ts                # GET 复盘聚合
│  ├─ globals.css                # 设计变量、组件类、Markdown 预览排版、动画
│  ├─ icon.svg                   # 站点图标
│  ├─ layout.tsx
│  └─ page.tsx                   # 重定向到 /pipeline
├─ components/
│  ├─ analytics/AnalyticsView.tsx
│  ├─ calendar/CalendarView.tsx
│  ├─ pipeline/PipelineBoard.tsx
│  ├─ AppShell.tsx               # 桌面侧边栏 / 移动端导航
│  ├─ ContentDrawer.tsx          # 新建 / 编辑抽屉（Portal 挂载到 body）
│  ├─ MarkdownPreview.tsx        # 安全、轻量的 Markdown 预览
│  ├─ PlatformBadge.tsx          # 平台徽章、状态徽章、色点
│  └─ ToastProvider.tsx
├─ lib/
│  ├─ db.ts                      # SQLite 单例、WAL、外键、事务化迁移
│  ├─ seed.ts                    # 8 条示例内容（日期相对首次启动当天）
│  ├─ types.ts                   # 领域类型与枚举
│  ├─ constants.ts               # 平台 / 状态配色与中文标签
│  ├─ validation.ts              # 请求体与字段校验
│  ├─ errors.ts / http.ts        # 业务错误与统一 JSON 错误响应
│  ├─ contents.ts                # 行 → 领域对象映射（tags JSON 解析）
│  ├─ date.ts / format.ts        # 本地日期计算、数字格式化
│  └─ client-api.ts              # 浏览器端请求封装
├─ db/migrations/001_init.sql    # 版本化 DDL（PRAGMA user_version = 1）
├─ scripts/
│  ├─ db-smoke.ts                # 临时库上验证迁移、种子、约束、UPSERT、级联删除
│  ├─ api-smoke.mjs              # 对运行中的服务做真实 HTTP 写入验证并清理
│  └─ ui-smoke.mjs               # Chrome 驱动三页完整交互并清理
├─ docs/DATA_DICTIONARY.md       # 数据字典、约束、索引与设计取舍
├─ data/.gitkeep                 # SQLite 文件运行时生成，已加入 .gitignore
├─ package.json / tsconfig.json / next.config.ts
├─ tailwind.config.ts / postcss.config.mjs
└─ README.md
```

## 数据模型

只有两张业务表，详见 [`docs/DATA_DICTIONARY.md`](docs/DATA_DICTIONARY.md)。

- `contents`：`id`、`title`、`platform`（`xiaohongshu | bilibili | wechat | douyin | youtube`）、`status`（`idea | writing | editing | scheduled | published`）、`script_body`（Markdown）、`tags`（JSON 字符串数组文本）、`scheduled_date`（`YYYY-MM-DD` 或 `NULL`）、`created_at`、`updated_at`。
- `metrics`：`id`、`content_id`（唯一、外键 → `contents.id`，`ON DELETE CASCADE`）、`views`、`likes`、`comments`、`favorites`、`updated_at`。

关键规则：

- 每个 `content_id` 最多一条 `metrics` 记录，流量保存使用 `INSERT ... ON CONFLICT(content_id) DO UPDATE` 幂等写入。
- 只有 `status = 'published'` 的内容允许录入流量（API 返回 `409`）；已发布但尚未录入的内容以 0 展示并带「待录入」标记。
- 内容移出 `published` 时保留其 `metrics` 行但不在复盘中统计；删除内容时 `metrics` 级联删除。
- 已发布内容的发布日期：优先 `scheduled_date`，为空时回退到 `updated_at` 的本地日期（`COALESCE(scheduled_date, date(updated_at, 'localtime'))`）。
- 所有日期均为服务端本地日历日期，时间戳统一为 UTC ISO 8601 字符串。

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/contents?platform=&status=` | 按最近更新倒序返回内容列表，可选平台 / 状态筛选 |
| `POST` | `/api/contents` | 新建内容；`title`、`platform` 必填，`status` 默认 `idea`；返回 `201` |
| `PATCH` | `/api/contents/:id` | 局部更新白名单字段（标题、平台、状态、脚本、标签、排期日期） |
| `DELETE` | `/api/contents/:id` | 删除内容并级联删除其流量记录 |
| `PUT` | `/api/contents/:id/metrics` | 写入 / 覆盖已发布内容的播放、点赞、评论、收藏（非负整数） |
| `GET` | `/api/analytics` | 返回 `summary`、`platformStats`、`trend`、`items` 与生成时间 |

错误统一返回 `{ "error": "中文提示" }`，状态码使用 `400`（校验失败）、`404`（内容不存在）、`409`（非已发布内容录入流量）、`500`（未预期异常）。

## 验证与测试命令

先启动服务，再运行接口 / 浏览器冒烟（两个脚本都会自动清理测试数据；`ui:smoke` 需要本机 Chrome 或 Edge，可用 `CHROME_PATH` 指定）：

```bash
npm run typecheck    # TypeScript 严格检查
npm run db:smoke     # 在临时 SQLite 文件上验证迁移、种子与约束（不触碰 data/）
npm run build        # 生产构建
npm run api:smoke    # 需要服务已启动：对真实接口做写入、更新、聚合、删除验证
npm run ui:smoke     # 需要服务已启动：真实浏览器驱动三页完整交互
```

本次交付前的实际检查结果（2026-12-17）：

- `npm run typecheck`：通过，无 TypeScript 报错。
- `npm run db:smoke`：通过 26 项检查（自动建库、版本 1、8 条示例 / 4 条流量、2 张表、约束拒绝非法数据、UPSERT、级联删除、重启幂等）。
- `npm run build`：通过，`/pipeline`、`/calendar`、`/analytics` 及 4 组 API 路由均成功产出。
- `npm run api:smoke`：通过 35 项检查（新建灵感、空标题 / 非法平台 / 非法日期 / 负数 / 小数 / 非发布内容录流量均被拒绝、编辑落库、发布、两次 UPSERT 后 KPI 精确刷新、平台与趋势聚合、删除后恢复初始聚合）。
- `npm run ui:smoke`：通过 20 项检查（真实 Chrome 中完成快速记灵感、抽屉编辑、Markdown 预览、真实鼠标拖拽流转、点击空白日期新建排期、图表实际绘制、行内保存后 KPI 刷新并还原、测试数据清理）。

> 测试会短暂写入并删除测试内容；交付前已停止验证服务并清除本次生成的 `data/content-studio.db*`，你首次执行 `npm run dev` 时会按当天日期重新生成示例数据。

## 设计取舍与已知边界

- **两表结构**：`metrics` 与内容一对一，不单独建流水表，保持 MVP 简单；因此只保存当前累计值，不保留每次修改的历史快照。若后续要做增长曲线，可新增 `metric_snapshots` 迁移。
- **状态流转**：不强制相邻流转，允许把卡片从任意列拖到另一列（含直接拖到「已发布」）；所有状态变更都通过同一 `PATCH` 校验并写入。未设置日期的 `scheduled` 内容会在卡片上提示「待排期」。
- **日期与统计**：`scheduled_date` 同时承担排期日和发布日期两个语义；未设置时统计按最后更新时间归日，避免已发布内容从图表中消失。
- **Markdown**：预览为自实现的轻量解析（标题 h1–h4、加粗 / 斜体 / 行内代码、有序 / 无序 / 任务列表、引用、围栏代码块、分割线），只输出 React 节点、不使用 `innerHTML`；不支持表格、图片与原始 HTML 标签。
- **拖拽范围**：跨列拖拽会持久化状态；同列内拖动不会改变顺序，列内按 `updated_at` 倒序。
- **示例数据**：`lib/seed.ts` 中 8 条内容覆盖 5 个平台和 5 种状态；其中 4 条已发布内容（公众号 / 抖音 / B站 / 小红书）带有流量数据，用于直接预览 KPI 与图表。
- **未包含**：多用户协作、权限、附件上传、定时自动发布、数据导出、合规留存策略。这些均不在本次 MVP 需求内，且保存期限等政策不应由程序擅自决定。

## 许可证

本项目采用 [MIT License](LICENSE)。
