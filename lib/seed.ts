import type Database from "better-sqlite3";
import type { Platform, Status } from "./types";

interface SeedContent {
  title: string;
  platform: Platform;
  status: Status;
  tags: string[];
  /** 相对首次启动当天的偏移天数；null 表示尚未排期 */
  scheduledOffset: number | null;
  /** 用于让看板列内按最近更新排序 */
  updatedHoursAgo: number;
  createdHoursAgo: number;
  script: string;
  metrics?: {
    views: number;
    likes: number;
    comments: number;
    favorites: number;
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** 以本地日历计算相对日期，避免跨时区时排期偏移一天。 */
function localDateKey(offsetDays: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const SEED_CONTENTS: SeedContent[] = [
  {
    title: "通勤包里到底该装什么？极简 7 件清单",
    platform: "xiaohongshu",
    status: "idea",
    tags: ["极简生活", "通勤", "好物"],
    scheduledOffset: null,
    updatedHoursAgo: 1,
    createdHoursAgo: 2,
    script: `# 通勤包 7 件清单

> 核心角度：不是「带得越多越安心」，而是只留下每天真正会用到的 7 件。

## 开头钩子
- 场景：早高峰地铁里，翻包找耳机翻了三站
- 反转：把通勤包从 15 件减到 7 件后，我反而再也没迟到过

## 正文结构
1. **数码**：手机、降噪耳机、充电宝（带三合一短线）
2. **补妆**：润唇膏和护手霜二选一
3. **应急**：折叠伞、纸巾
4. **收尾**：帆布托特包和轻量双肩包怎么选

## 互动引导
评论区聊聊：你通勤包里最离不开的一件东西是什么？`,
  },
  {
    title: "我用 30 天把桌面改造成了「零干扰」工作区",
    platform: "bilibili",
    status: "writing",
    tags: ["桌面改造", "效率", "数码"],
    scheduledOffset: null,
    updatedHoursAgo: 6,
    createdHoursAgo: 28,
    script: `# 30 天零干扰桌面改造

## 视频目标
- 时长：8–10 分钟
- 核心观点：**整洁不是目的，降低每次坐下时的决策成本才是。**

## 分镜大纲
1. **0:00–0:40 改造前**：线材缠绕、屏幕反光，手机一响就想拿起来。手持俯拍 + 原声。
2. **0:40–3:30 清空桌面**：只留下电脑、台灯、水杯三样东西。延时摄影记录 30 分钟。
3. **3:30–6:30 理线与支架**：显示器抬高 10cm，理线槽全部藏到桌下，暖光台灯放在左前方。
4. **6:30–9:00 建立启动仪式**：手机放到客厅充电，坐下先写 3 行今日重点，再打开剪辑软件。
5. **9:00–结束 30 天后的变化**：进入专注状态从 20 分钟缩短到 3 分钟，附上花费清单。

## 口播金句
> 你不需要更大的桌子，只需要更少的干扰。

## 下期预告
500 元以内的桌面升级清单，评论区征集大家最想换掉的桌搭单品。`,
  },
  {
    title: "From 0 to 10K: My Honest 6-Month Creator System",
    platform: "youtube",
    status: "editing",
    tags: ["创作者成长", "海外运营", "YouTube"],
    scheduledOffset: 2,
    updatedHoursAgo: 10,
    createdHoursAgo: 54,
    script: `# From 0 to 10K — Video Outline

## Hook (0:00–0:25)
- Show the real dashboard: 0 → 10,000 subscribers in 26 weeks.
- Promise: **no growth hacks, no bought views** — just the weekly system I still use.

## Chapters
1. **The content loop** — one long-form video → three Shorts → one newsletter.
2. **Packaging first** — write the title and thumbnail idea before scripting.
3. **The 48-hour review** — what I check in YouTube Studio after every upload.
4. **What I stopped doing** — daily posting, trend chasing, and obsessing over CTR.

## B-roll checklist
- Screen recording of the first video vs. the latest one
- Calendar view with 26 weekly publishing slots
- Close-up of the review spreadsheet

## Closing
- The first 100 subscribers are the hardest. Ask viewers to tell me their niche in the comments.`,
  },
  {
    title: "别再堆功能了：小团队做内容的 5 个减法",
    platform: "wechat",
    status: "scheduled",
    tags: ["内容运营", "团队协作", "方法论"],
    scheduledOffset: 1,
    updatedHoursAgo: 16,
    createdHoursAgo: 76,
    script: `# 小团队做内容的 5 个减法

> 写给 3–10 人内容团队：流程越轻，更新越稳。

## 01 减目标：只盯一个核心指标
每篇内容只服务一个目的：涨粉、转化或建立认知，不要一张表里塞满十几个指标。

## 02 减环节：三审变一审
把「选题会 → 大纲 → 初稿 → 终稿」压缩成两个确认点：**选题确认、发布前终审**。

## 03 减工具：内容只留一个入口
选题、脚本、排期、数据都回到同一张工作台，减少在群聊里找版本。

## 04 减栏目：砍掉数据最差的两个固定栏目
连续观察 4 周，把更新频率让给表现最稳定的栏目。

## 05 减复盘：只问三个问题
- 哪篇带来了最多新增关注？
- 哪个开头留住了最多人？
- 下周要复用哪一个做法？

## 结尾
文末放一份「内容周会模板」领取方式，引导添加企微。`,
  },
  {
    title: "从 0 到 1 搭建内容选题库：一套能落地的 SOP",
    platform: "wechat",
    status: "published",
    tags: ["选题库", "内容SOP", "运营干货"],
    scheduledOffset: -2,
    updatedHoursAgo: 22,
    createdHoursAgo: 264,
    script: `# 从 0 到 1 搭建内容选题库：一套能落地的 SOP

## 为什么你的选题库总是用不起来
大多数选题库只是「链接收藏夹」：没有状态、没有负责人、没有截止时间，最后没人再看。

## 第一步：统一收口
所有灵感先进同一个池子，只记三样东西：**一句话标题、目标平台、为什么现在做**。

## 第二步：给选题分层
- 常青选题：搜索长尾，持续带来新读者
- 热点选题：48 小时内跟进，强调时效
- 系列选题：拆成 3–5 篇，形成连续追更

## 第三步：用状态推动，而不是用表格催人
` + "`灵感 → 撰写 → 制作 → 待发布 → 已发布`" + `，每张卡片只能停在一个状态里，周会只看卡在哪一步。

## 第四步：让数据回到选题
发布 7 天后回填播放、点赞、评论、收藏。把平均播放量最高的平台和栏目，作为下个月的重点。

## 附：本周就能做的 3 件事
1. 建一个共享选题池
2. 清理两周内没有推进的选题
3. 给每个选题加上计划发布日期`,
    metrics: { views: 42300, likes: 2860, comments: 214, favorites: 6750 },
  },
  {
    title: "3 秒留住人：我拆解了 50 条爆款视频的开头",
    platform: "douyin",
    status: "published",
    tags: ["短视频", "完播率", "运营干货"],
    scheduledOffset: -6,
    updatedHoursAgo: 74,
    createdHoursAgo: 360,
    script: `# 3 秒留住人：拆解 50 条爆款开头

## 先说结论
前 3 秒只做一件事：**让观众意识到「这条视频和我有关」。**

## 50 条爆款里最高频的 4 种开头
1. **结果前置**：先给最终效果，再倒推过程
2. **反常识**：「别再早起了」比「如何早起」更容易停下手指
3. **点名人群**：「如果你是 3 人以下的小团队」
4. **制造缺口**：「我拆了 50 条视频，只留下 4 个规律」

## 直接套用的开头公式
- 痛点 + 时间 + 结果：每天花 2 小时找选题？我用一张表压缩到 15 分钟。
- 否定惯性做法：别再这样写标题了，平台早就不吃这一套。

## 剪辑提醒
- 第一帧就要有信息，不要放 logo 片头
- 字幕关键词加粗变色
- 第 3 秒前至少完成一次画面变化

## 互动
把你最近卡住的开头发在评论区，我用这套框架帮你改。`,
    metrics: { views: 238000, likes: 18500, comments: 1420, favorites: 12600 },
  },
  {
    title: "一台手机拍出电影感：普通人也能学会的 5 个镜头语言",
    platform: "bilibili",
    status: "published",
    tags: ["手机摄影", "镜头语言", "视频教程"],
    scheduledOffset: -12,
    updatedHoursAgo: 194,
    createdHoursAgo: 480,
    script: `# 一台手机拍出电影感：5 个镜头语言

> 设备：一台手机 + 一个 59 元桌面三脚架。电影感来自选择，不来自器材。

## 01 先定景别，再按录制
- 远景交代环境，中景讲动作，近景给情绪
- 一条 15 秒镜头里，至少让景别变化一次

## 02 用「前景遮挡」制造纵深
透过窗框、树叶、咖啡杯边缘拍人，画面立刻有层次。

## 03 运镜只选一种
推、拉、摇、移，一条镜头只做一件事。**慢，就是高级感的来源。**

## 04 利用现场光
侧逆光拍轮廓，窗边柔光拍面部，避免顶灯直射。锁定曝光和对焦后再拍。

## 05 剪辑时给呼吸感
- 动作完成后再多录 2 秒
- 转场优先用同方向运动衔接
- 环境音保留 20%，比纯 BGM 更真实

## 结尾
把你用手机拍过最满意的一帧发在评论区，下期选 3 条做逐帧拆解。`,
    metrics: { views: 156300, likes: 12400, comments: 986, favorites: 18700 },
  },
  {
    title: "早起 100 天后，我只留下了这 3 个习惯",
    platform: "xiaohongshu",
    status: "published",
    tags: ["早起", "习惯养成", "自我管理"],
    scheduledOffset: -18,
    updatedHoursAgo: 362,
    createdHoursAgo: 720,
    script: `# 早起 100 天，我只留下 3 个习惯

## 开头
第 1 周我定了 6 个早起目标，第 3 周全部放弃。第 100 天回头看，真正撑住我的只有 3 件小事。

## 1. 前一晚把「第一件事」写好
不是写待办清单，而是只写一件起床后 10 分钟内要做的事。**起床靠的不是意志力，而是确定性。**

## 2. 把手机留在卧室外面
闹钟换成 20 元的电子钟。醒来后先喝水、拉开窗帘，再决定要不要看消息。

## 3. 允许自己「只早起 20 分钟」
从 7:40 提前到 7:20，比直接定 5:30 更容易坚持。稳定比激进重要。

## 100 天后的变化
- 早晨多出一段不被打扰的阅读时间
- 熬夜次数明显减少
- 不再靠周末补觉

## 互动
你早起后最想做的第一件事是什么？评论区告诉我。`,
    metrics: { views: 86420, likes: 6320, comments: 418, favorites: 8910 },
  },
];

/**
 * 仅在数据库首次初始化（应用 migration v1）时调用。
 * 全部写入集中在调用方事务里，任何一条失败都会整体回滚。
 */
export function seedDatabase(db: Database.Database): void {
  const existing = db.prepare("SELECT COUNT(*) AS count FROM contents").get() as {
    count: number;
  };
  if (existing.count > 0) {
    return;
  }

  const insertContent = db.prepare(`
    INSERT INTO contents
      (title, platform, status, script_body, tags, scheduled_date, created_at, updated_at)
    VALUES
      (@title, @platform, @status, @script_body, @tags, @scheduled_date, @created_at, @updated_at)
  `);
  const insertMetrics = db.prepare(`
    INSERT INTO metrics (content_id, views, likes, comments, favorites, updated_at)
    VALUES (@content_id, @views, @likes, @comments, @favorites, @updated_at)
  `);

  const now = Date.now();
  const hour = 60 * 60 * 1000;

  for (const item of SEED_CONTENTS) {
    const updatedAt = new Date(now - item.updatedHoursAgo * hour).toISOString();
    const createdAt = new Date(now - item.createdHoursAgo * hour).toISOString();
    const result = insertContent.run({
      title: item.title,
      platform: item.platform,
      status: item.status,
      script_body: item.script,
      tags: JSON.stringify(item.tags),
      scheduled_date:
        item.scheduledOffset === null ? null : localDateKey(item.scheduledOffset),
      created_at: createdAt,
      updated_at: updatedAt,
    });

    if (item.metrics) {
      insertMetrics.run({
        content_id: Number(result.lastInsertRowid),
        views: item.metrics.views,
        likes: item.metrics.likes,
        comments: item.metrics.comments,
        favorites: item.metrics.favorites,
        updated_at: new Date(now - Math.max(1, item.updatedHoursAgo - 1) * hour).toISOString(),
      });
    }
  }
}
