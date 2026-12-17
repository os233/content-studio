# Content Studio 数据字典

- 数据库引擎：SQLite（better-sqlite3，WAL 模式，`foreign_keys = ON`）
- Schema 版本：`PRAGMA user_version = 1`
- 版本化 DDL：[`db/migrations/001_init.sql`](../db/migrations/001_init.sql)
- 默认文件：`data/content-studio.db`（可用 `DATABASE_PATH` 覆盖）
- 初始化方式：应用首次访问数据库时在单个事务中执行未应用的迁移并写入示例数据；任一步失败整体回滚

## 1. 实体关系

```text
contents (内容主表) 1 ──── 0..1 metrics (流量复盘表)
         id  ◄──────────────  content_id  (UNIQUE, ON DELETE CASCADE)
```

- 一条内容最多有一条流量记录；流量记录必须依附于一条已存在的内容。
- 删除 `contents` 行时，对应 `metrics` 行自动级联删除。
- 更新内容主表字段不会修改 `metrics.updated_at`；流量保存也不会修改 `contents.updated_at`。

## 2. 表 `contents`

| 列 | 类型 | 空值 / 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | 非空，自增 | `PRIMARY KEY AUTOINCREMENT` | 内容主键 |
| `title` | `TEXT` | 非空 | `CHECK (length(trim(title)) BETWEEN 1 AND 200)` | 标题；应用层写入前会 `trim` |
| `platform` | `TEXT` | 非空 | `CHECK` 枚举 | 发布平台，见 §4 |
| `status` | `TEXT` | 非空，默认 `'idea'` | `CHECK` 枚举 | 制作状态，见 §4 |
| `script_body` | `TEXT` | 非空，默认 `''` | `CHECK (length(script_body) <= 100000)` | Markdown 脚本或提纲原文 |
| `tags` | `TEXT` | 非空，默认 `'[]'` | `CHECK` 为合法 JSON 数组 | 标签以 JSON 字符串数组文本保存，例如 `["运营干货","短视频"]`；API 对外始终返回 `string[]` |
| `scheduled_date` | `TEXT` | 可空，默认 `NULL` | `CHECK`：`NULL` 或 `YYYY-MM-DD` 且为真实日期 | 排期日期；对已发布内容同时作为发布日期（本地日历日） |
| `created_at` | `TEXT` | 非空 | — | 创建时间，UTC ISO 8601（如 `2026-12-17T14:16:45.123Z`） |
| `updated_at` | `TEXT` | 非空 | — | 最近更新时间，UTC ISO 8601；用于看板列内倒序与发布日期兜底 |

索引：

| 索引 | 列 | 服务的访问路径 |
| --- | --- | --- |
| `idx_contents_status_updated` | `(status, updated_at DESC)` | 看板按状态取列并按最近更新排序；`GET /api/contents?status=` |
| `idx_contents_scheduled_date` | `(scheduled_date)` | 日历按月/按日渲染、日期检索；`scheduled_date IS NULL` 的快速判断 |
| `idx_contents_platform` | `(platform)` | 看板平台筛选、`GET /api/contents?platform=` |

## 3. 表 `metrics`

| 列 | 类型 | 空值 / 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | 非空，自增 | `PRIMARY KEY AUTOINCREMENT` | 流量记录主键 |
| `content_id` | `INTEGER` | 非空 | `UNIQUE`，`REFERENCES contents(id) ON DELETE CASCADE` | 关联内容；唯一约束同时保证 UPSERT 冲突目标有效 |
| `views` | `INTEGER` | 非空，默认 0 | `CHECK (views >= 0)` | 播放 / 阅读量 |
| `likes` | `INTEGER` | 非空，默认 0 | `CHECK (likes >= 0)` | 点赞数 |
| `comments` | `INTEGER` | 非空，默认 0 | `CHECK (comments >= 0)` | 评论数 |
| `favorites` | `INTEGER` | 非空，默认 0 | `CHECK (favorites >= 0)` | 收藏数 |
| `updated_at` | `TEXT` | 非空 | — | 流量数据最近保存时间，UTC ISO 8601 |

唯一约束 `content_id` 由 SQLite 自动建立唯一索引，用于 `LEFT JOIN metrics m ON m.content_id = c.id` 与 `ON CONFLICT(content_id) DO UPDATE`。

## 4. 枚举值

### platform（发布平台）

| 存储值 | 页面标签 | 主色 | 浅底色 |
| --- | --- | --- | --- |
| `xiaohongshu` | 小红书 | `#E04A78` | `#FCECF2` |
| `bilibili` | B站 | `#1C9AB8` | `#E8F6FA` |
| `wechat` | 公众号 | `#2F9E6E` | `#E9F7F0` |
| `douyin` | 抖音 | `#343946` | `#EEF0F4` |
| `youtube` | YouTube | `#D7482F` | `#FCEEE9` |

### status（制作状态，即看板从左到右的 5 列）

| 存储值 | 页面标签 | 含义 |
| --- | --- | --- |
| `idea` | 灵感池 | 只记录了想法或初步角度，尚未开始写 |
| `writing` | 撰写中 | 正在打磨脚本 / 提纲 / 文案 |
| `editing` | 剪辑制作 | 拍摄、剪辑、排版等制作阶段 |
| `scheduled` | 待发布 | 已确定排期，等待发布 |
| `published` | 已发布 | 已发布，可进入流量复盘并录入数据 |

## 5. 约束分层：数据库能保证 vs 应用层保证

| 规则 | 保证位置 | 说明 |
| --- | --- | --- |
| 枚举、标题非空且 ≤200 字、脚本 ≤10 万字、标签为 JSON 数组、日期格式与真实性、指标非负 | 数据库 `CHECK` | 即使绕过 API 直接写库也会被拒绝 |
| 一条内容最多一条 `metrics`；指标必须关联存在的内容；内容删除时级联删除指标 | 数据库 `UNIQUE` + `FOREIGN KEY`（需 `foreign_keys = ON`） | 连接初始化时已开启 |
| 标签去重（忽略大小写）、最多 8 个、单个 ≤20 字、不允许逗号 | 应用层 `lib/validation.ts`（同时前端标签输入做友好提示） | 数据库只校验 JSON 数组结构 |
| 指标必须为非负整数、≤ 9,999,999,999，且四个字段同时提交 | 应用层 `lib/validation.ts` | SQLite 的 `INTEGER` 可存更大整数，业务上限由应用控制 |
| 只有 `published` 状态可以保存流量 | 应用层 `PUT /api/contents/:id/metrics` | 数据库不限制，因为状态可来回流转、指标需保留历史值 |
| 已发布内容的发布日期口径（`scheduled_date` 优先，否则 `updated_at` 本地日期） | 应用层聚合 SQL `COALESCE(...)` | 属于统计口径而非存储约束 |
| 状态是否允许跨列直接流转 / 发布前是否必须有排期日期 | 未强制 | MVP 允许任意合法状态互转，`scheduled` 无日期时前端提示「待排期」 |

## 6. 关键写入与查询

### 新建内容

```sql
INSERT INTO contents
  (title, platform, status, script_body, tags, scheduled_date, created_at, updated_at)
VALUES
  (@title, @platform, @status, @script_body, @tags, @scheduled_date, @created_at, @updated_at);
```

`tags` 绑定为 `JSON.stringify(tags)`；`scheduled_date` 为 `YYYY-MM-DD` 或 `NULL`；`created_at` / `updated_at` 由应用生成 UTC ISO 字符串。

### 拖拽 / 编辑更新（白名单动态 SET）

```sql
UPDATE contents
SET status = @status, scheduled_date = @scheduled_date, tags = @tags, updated_at = @updated_at
WHERE id = @id;
```

### 流量 UPSERT（幂等，单条内容仅一行）

```sql
INSERT INTO metrics (content_id, views, likes, comments, favorites, updated_at)
VALUES (@content_id, @views, @likes, @comments, @favorites, @updated_at)
ON CONFLICT(content_id) DO UPDATE SET
  views = excluded.views,
  likes = excluded.likes,
  comments = excluded.comments,
  favorites = excluded.favorites,
  updated_at = excluded.updated_at;
```

### 复盘基础查询

```sql
SELECT
  c.id, c.title, c.platform, c.tags, c.scheduled_date,
  COALESCE(c.scheduled_date, date(c.updated_at, 'localtime')) AS publish_date,
  m.id AS metrics_id,
  COALESCE(m.views, 0) AS views,
  COALESCE(m.likes, 0) AS likes,
  COALESCE(m.comments, 0) AS comments,
  COALESCE(m.favorites, 0) AS favorites,
  m.updated_at AS metrics_updated_at
FROM contents c
LEFT JOIN metrics m ON m.content_id = c.id
WHERE c.status = 'published'
ORDER BY publish_date DESC, c.id DESC;
```

`GET /api/analytics` 在此基础上用应用层一次遍历计算：

- `summary`：`publishedCount`、`totalViews`、`totalLikes`、`totalComments`、`totalFavorites`、`totalInteractions = likes + comments + favorites`、`avgViews = round(totalViews / publishedCount)`（无已发布内容时为 0）。
- `platformStats`：按枚举顺序输出全部 5 个平台；`count` 为该平台已发布篇数，`avgViews = round(totalViews / count)`（`count = 0` 时为 0）。
- `trend`：按 `publish_date` 聚合当天的播放 / 点赞 / 评论 / 收藏与篇数，按日期升序，最多返回最近 14 个发布日。

## 7. 示例数据（首次初始化写入 8 条内容 + 4 条流量）

| # | 标题 | 平台 | 状态 | 排期 / 发布日 | 流量数据 |
| --- | --- | --- | --- | --- | --- |
| 1 | 通勤包里到底该装什么？极简 7 件清单 | 小红书 | `idea` | 未排期 | — |
| 2 | 我用 30 天把桌面改造成了「零干扰」工作区 | B站 | `writing` | 未排期 | — |
| 3 | From 0 to 10K: My Honest 6-Month Creator System | YouTube | `editing` | 今天 + 2 天 | — |
| 4 | 别再堆功能了：小团队做内容的 5 个减法 | 公众号 | `scheduled` | 今天 + 1 天 | — |
| 5 | 从 0 到 1 搭建内容选题库：一套能落地的 SOP | 公众号 | `published` | 今天 − 2 天 | 42,300 / 2,860 / 214 / 6,750 |
| 6 | 3 秒留住人：我拆解了 50 条爆款视频的开头 | 抖音 | `published` | 今天 − 6 天 | 238,000 / 18,500 / 1,420 / 12,600 |
| 7 | 一台手机拍出电影感：普通人也能学会的 5 个镜头语言 | B站 | `published` | 今天 − 12 天 | 156,300 / 12,400 / 986 / 18,700 |
| 8 | 早起 100 天后，我只留下了这 3 个习惯 | 小红书 | `published` | 今天 − 18 天 | 86,420 / 6,320 / 418 / 8,910 |

流量数据顺序：播放或阅读 / 点赞 / 评论 / 收藏。合计口径：播放 523,020、点赞 40,080、评论 3,038、收藏 46,960、互动 90,078、平均单篇播放 130,755。示例日期以**首次启动当天**为基准生成，之后保持不变。

## 8. 迁移与演进

- 当前仅一个迁移 `001_init.sql`，执行后写入 `PRAGMA user_version = 1`。
- `lib/db.ts` 的 `MIGRATIONS` 数组按版本升序执行 `version > user_version` 的 SQL 文件；新增结构变更时添加 `002_xxx.sql` 并在数组登记，不要修改已发布的迁移文件。
- 迁移和首次种子数据在同一个 SQLite 事务中执行；`PRAGMA foreign_keys` 属于连接级设置，无法在事务内修改，因此由连接初始化阶段设置。
- `001_init.sql` 使用 `CREATE TABLE IF NOT EXISTS`，但版本推进以 `user_version` 为准；已有数据库不会重复写入示例数据。

### 待确认 / 后续可能需要的新迁移

1. **数据留存期限**：当前删除内容即级联删除流量，没有软删除或归档期限；若业务有留存 / 合规要求，需要新增 `deleted_at` 或归档表。
2. **指标历史快照**：当前 `metrics` 只保存最新累计值；若要观察同一篇内容发布后 1 / 3 / 7 / 30 天的增长，需要新增 `metric_snapshots(content_id, captured_at, views, ...)` 流水表。
3. **状态流转规则**：是否允许跳过中间状态、发布前是否必须填写排期日期、是否禁止把已发布内容拖回制作中，当前均未硬性限制；如需要，可在应用层增加状态机校验或数据库触发器。
4. **组织隔离与负责人**：当前为单机单用户；多人协作需新增用户 / 空间维度与权限控制，不适合只在现有两张表上追加字段草率实现。

## 9. 验证记录

2026-12-17 在临时 SQLite 文件上执行 `npm run db:smoke`，26 项检查全部通过，覆盖：`user_version = 1`、仅 `contents` / `metrics` 两张业务表、首次生成 8 条内容与 4 条流量、5 种状态与 5 个平台覆盖、重开数据库不重复种子、新增 / 更新 / UPSERT / JOIN 查询、非法枚举 / 空白标题 / 非法日期（`2026-02-31`）/ 非数组标签 / 负指标 / 重复指标 / 无效外键均被约束拒绝、删除内容级联清理 `metrics`。接口与浏览器层验证见根目录 `README.md`。
