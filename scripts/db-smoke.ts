import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * 数据库冒烟脚本：在临时 SQLite 文件上验证迁移、首次种子、约束、UPSERT 与级联删除。
 * 不触碰 data/content-studio.db；运行：npm run db:smoke
 */
async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "content-studio-smoke-"));
  const dbPath = path.join(tempDir, "smoke.db");
  process.env.DATABASE_PATH = dbPath;

  let passed = 0;
  function check(condition: unknown, message: string): asserts condition {
    if (!condition) {
      throw new Error(`断言失败：${message}`);
    }
    passed += 1;
    console.log(`  ✓ ${message}`);
  }
  function expectThrow(action: () => unknown, pattern: RegExp, message: string) {
    let thrown: unknown = null;
    try {
      action();
    } catch (error) {
      thrown = error;
    }
    if (!(thrown instanceof Error) || !pattern.test(thrown.message)) {
      throw new Error(
        `断言失败：${message}（期望匹配 ${pattern}，实际：${
          thrown instanceof Error ? thrown.message : String(thrown)
        }）`,
      );
    }
    passed += 1;
    console.log(`  ✓ ${message}`);
  }

  let db: import("better-sqlite3").Database | null = null;

  try {
    console.log(`临时数据库：${dbPath}`);
    const { getDb } = await import("../lib/db");
    db = getDb();
    const firstHandle = db;

    console.log("\n[1] 首次初始化与示例数据");
    check(fs.existsSync(dbPath), "首次访问时自动创建 SQLite 文件");
    check(Number(db.pragma("user_version", { simple: true })) === 1, "迁移版本 user_version = 1");
    check(
      Number(db.pragma("foreign_keys", { simple: true })) === 1,
      "外键约束已开启",
    );

    const tableNames = (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all() as Array<{ name: string }>
    ).map((row) => row.name);
    check(
      tableNames.length === 2 && tableNames[0] === "contents" && tableNames[1] === "metrics",
      "数据库只包含 contents 与 metrics 两张业务表",
    );

    const countContents = () =>
      Number(
        (db!.prepare("SELECT COUNT(*) AS count FROM contents").get() as { count: number }).count,
      );
    const countMetrics = () =>
      Number(
        (db!.prepare("SELECT COUNT(*) AS count FROM metrics").get() as { count: number }).count,
      );

    check(countContents() === 8, "首次初始化写入 8 条示例内容");
    check(countMetrics() === 4, "4 条已发布示例内容各自带有流量数据");

    const statuses = (
      db.prepare("SELECT DISTINCT status FROM contents ORDER BY status").all() as Array<{
        status: string;
      }>
    ).map((row) => row.status);
    check(
      ["editing", "idea", "published", "scheduled", "writing"].every((status) =>
        statuses.includes(status),
      ),
      "示例数据覆盖 5 种制作状态",
    );

    const platforms = (
      db.prepare("SELECT DISTINCT platform FROM contents ORDER BY platform").all() as Array<{
        platform: string;
      }>
    ).map((row) => row.platform);
    check(
      ["bilibili", "douyin", "wechat", "xiaohongshu", "youtube"].every((platform) =>
        platforms.includes(platform),
      ),
      "示例数据覆盖 5 个发布平台",
    );

    const publishedWithoutMetrics = Number(
      (
        db
          .prepare(
            "SELECT COUNT(*) AS count FROM contents c LEFT JOIN metrics m ON m.content_id = c.id WHERE c.status = 'published' AND m.id IS NULL",
          )
          .get() as { count: number }
      ).count,
    );
    check(publishedWithoutMetrics === 0, "所有已发布示例内容都有 metrics 记录");

    const badJson = db
      .prepare("SELECT tags FROM contents WHERE id = 1")
      .get() as { tags: string };
    check(Array.isArray(JSON.parse(badJson.tags)), "tags 以合法 JSON 数组文本持久化");

    console.log("\n[2] 单例与重复启动幂等");
    check(getDb() === firstHandle, "同一进程内复用同一个数据库句柄");
    db.close();
    delete (globalThis as { __contentStudioDb?: unknown }).__contentStudioDb;
    db = getDb();
    check(countContents() === 8 && countMetrics() === 4, "重新打开已有数据库不会重复写入示例数据");

    console.log("\n[3] 代表性写入、约束与查询");
    const now = new Date().toISOString();
    const insertContent = db.prepare(`
      INSERT INTO contents (title, platform, status, script_body, tags, scheduled_date, created_at, updated_at)
      VALUES (@title, @platform, @status, @script_body, @tags, @scheduled_date, @created_at, @updated_at)
    `);

    const inserted = insertContent.run({
      title: "冒烟测试：一条临时的选题",
      platform: "xiaohongshu",
      status: "idea",
      script_body: "# 临时脚本\n- 仅用于验证",
      tags: JSON.stringify(["冒烟测试", "临时"]),
      scheduled_date: null,
      created_at: now,
      updated_at: now,
    });
    const testId = Number(inserted.lastInsertRowid);
    check(Number.isInteger(testId) && testId > 0, "新增一条灵感内容并拿到自增主键");
    check(
      (db.prepare("SELECT status FROM contents WHERE id = ?").get(testId) as { status: string })
        .status === "idea",
      "新内容默认处于 idea 状态",
    );

    db.prepare(
      "UPDATE contents SET status = 'published', scheduled_date = ?, updated_at = ? WHERE id = ?",
    ).run("2026-12-01", new Date().toISOString(), testId);

    const upsertMetrics = db.prepare(`
      INSERT INTO metrics (content_id, views, likes, comments, favorites, updated_at)
      VALUES (@content_id, @views, @likes, @comments, @favorites, @updated_at)
      ON CONFLICT(content_id) DO UPDATE SET
        views = excluded.views,
        likes = excluded.likes,
        comments = excluded.comments,
        favorites = excluded.favorites,
        updated_at = excluded.updated_at
    `);
    upsertMetrics.run({
      content_id: testId,
      views: 1200,
      likes: 80,
      comments: 12,
      favorites: 45,
      updated_at: new Date().toISOString(),
    });
    upsertMetrics.run({
      content_id: testId,
      views: 2600,
      likes: 160,
      comments: 24,
      favorites: 90,
      updated_at: new Date().toISOString(),
    });

    const joined = db
      .prepare(
        `SELECT c.status, c.scheduled_date, m.views, m.likes, m.comments, m.favorites
         FROM contents c JOIN metrics m ON m.content_id = c.id WHERE c.id = ?`,
      )
      .get(testId) as {
      status: string;
      scheduled_date: string;
      views: number;
      likes: number;
      comments: number;
      favorites: number;
    };
    check(
      joined.status === "published" &&
        joined.scheduled_date === "2026-12-01" &&
        joined.views === 2600 &&
        joined.likes === 160,
      "状态流转 + 指标 UPSERT 生效，JOIN 查询返回最新数据",
    );
    check(
      Number(
        (
          db
            .prepare("SELECT COUNT(*) AS count FROM metrics WHERE content_id = ?")
            .get(testId) as { count: number }
        ).count,
      ) === 1,
      "同一 content_id 的重复保存只保留一条 metrics 记录",
    );

    const analyticsAggregate = db
      .prepare(
        `SELECT COUNT(*) AS published_count, COALESCE(SUM(m.views), 0) AS total_views
         FROM contents c LEFT JOIN metrics m ON m.content_id = c.id
         WHERE c.status = 'published'`,
      )
      .get() as { published_count: number; total_views: number };
    check(
      analyticsAggregate.published_count === 5 && analyticsAggregate.total_views === 525620,
      "已发布内容聚合查询结果正确（5 篇 / 525,620 次播放）",
    );

    console.log("\n[4] 非法数据被数据库约束拒绝");
    expectThrow(
      () =>
        insertContent.run({
          title: "非法平台",
          platform: "weibo",
          status: "idea",
          script_body: "",
          tags: "[]",
          scheduled_date: null,
          created_at: now,
          updated_at: now,
        }),
      /CHECK constraint failed/,
      "非法 platform 被 CHECK 约束拒绝",
    );
    expectThrow(
      () =>
        insertContent.run({
          title: "   ",
          platform: "douyin",
          status: "idea",
          script_body: "",
          tags: "[]",
          scheduled_date: null,
          created_at: now,
          updated_at: now,
        }),
      /CHECK constraint failed/,
      "纯空白标题被 CHECK 约束拒绝",
    );
    expectThrow(
      () =>
        insertContent.run({
          title: "非法日期",
          platform: "douyin",
          status: "scheduled",
          script_body: "",
          tags: "[]",
          scheduled_date: "2026-02-31",
          created_at: now,
          updated_at: now,
        }),
      /CHECK constraint failed/,
      "不存在的日期 2026-02-31 被 CHECK 约束拒绝",
    );
    expectThrow(
      () =>
        insertContent.run({
          title: "非法标签",
          platform: "douyin",
          status: "idea",
          script_body: "",
          tags: "{\"not\":\"array\"}",
          scheduled_date: null,
          created_at: now,
          updated_at: now,
        }),
      /CHECK constraint failed/,
      "非数组 JSON 的 tags 被 CHECK 约束拒绝",
    );
    expectThrow(
      () =>
        upsertMetrics.run({
          content_id: testId,
          views: -1,
          likes: 0,
          comments: 0,
          favorites: 0,
          updated_at: new Date().toISOString(),
        }),
      /CHECK constraint failed/,
      "负数播放量被 CHECK 约束拒绝",
    );
    expectThrow(
      () =>
        db!
          .prepare(
            "INSERT INTO metrics (content_id, views, likes, comments, favorites, updated_at) VALUES (?, 1, 1, 1, 1, ?)",
          )
          .run(testId, new Date().toISOString()),
      /UNIQUE constraint failed/,
      "同一内容的第二条 metrics 记录被 UNIQUE 约束拒绝",
    );
    expectThrow(
      () =>
        db!
          .prepare(
            "INSERT INTO metrics (content_id, views, likes, comments, favorites, updated_at) VALUES (999999, 1, 1, 1, 1, ?)",
          )
          .run(new Date().toISOString()),
      /FOREIGN KEY constraint failed/,
      "不存在的 content_id 被外键约束拒绝",
    );

    console.log("\n[5] 级联删除与数据还原");
    db.prepare("DELETE FROM contents WHERE id = ?").run(testId);
    check(
      Number(
        (
          db
            .prepare("SELECT COUNT(*) AS count FROM metrics WHERE content_id = ?")
            .get(testId) as { count: number }
        ).count,
      ) === 0,
      "删除内容时关联 metrics 自动级联删除",
    );
    check(countContents() === 8 && countMetrics() === 4, "临时数据清理后示例数据保持 8 / 4 条");

    console.log(`\n数据库冒烟测试全部通过：${passed} 项检查。`);
  } finally {
    try {
      db?.close();
    } catch {
      // 忽略关闭异常，继续清理临时文件
    }
    delete (globalThis as { __contentStudioDb?: unknown }).__contentStudioDb;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("\n数据库冒烟测试失败：", error);
  process.exit(1);
});
