#!/usr/bin/env node
/**
 * HTTP 接口冒烟脚本：对运行中的服务做真实写入验证，并在结束时清理测试数据。
 * 用法：npm run api:smoke            （默认 http://localhost:3000）
 *       BASE_URL=http://localhost:3001 npm run api:smoke
 */
const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");

let passed = 0;
let createdId = null;

function check(condition, message, detail = "") {
  if (!condition) {
    throw new Error(`断言失败：${message}${detail ? `（${detail}）` : ""}`);
  }
  passed += 1;
  console.log(`  ✓ ${message}`);
}

async function request(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

function localDateKey(offsetDays) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function main() {
  console.log(`目标服务：${BASE_URL}`);
  const testDate = localDateKey(45);

  try {
    console.log("\n[1] 初始数据与示例完整性");
    const initial = await request("/api/contents");
    check(initial.status === 200, "GET /api/contents 返回 200");
    const baseContents = initial.data.contents;
    check(baseContents.length === 8, "初始返回 8 条示例内容", `实际 ${baseContents.length}`);
    check(
      ["idea", "writing", "editing", "scheduled", "published"].every((status) =>
        baseContents.some((item) => item.status === status),
      ),
      "示例数据覆盖 5 种状态",
    );
    check(
      ["xiaohongshu", "bilibili", "wechat", "douyin", "youtube"].every((platform) =>
        baseContents.some((item) => item.platform === platform),
      ),
      "示例数据覆盖 5 个平台",
    );
    check(
      baseContents.every(
        (item) =>
          Array.isArray(item.tags) &&
          typeof item.script_body === "string" &&
          typeof item.created_at === "string" &&
          typeof item.updated_at === "string",
      ),
      "返回结构符合 Content 类型（tags 为数组、时间字段齐全）",
    );

    const before = (await request("/api/analytics")).data;
    check(
      before.summary.publishedCount === 4 &&
        before.summary.totalViews === 523020 &&
        before.summary.totalInteractions === 90078 &&
        before.summary.avgViews === 130755,
      "初始流量汇总正确：4 篇 / 523,020 播放 / 90,078 互动 / 平均 130,755",
      JSON.stringify(before.summary),
    );
    check(before.items.length === 4 && before.trend.length === 4, "初始已发布列表与趋势点各 4 条");
    check(
      before.items.every((item) => item.has_metrics === true),
      "已发布示例内容都带有流量数据",
    );

    console.log("\n[2] 新建灵感与输入校验");
    const emptyTitle = await request("/api/contents", {
      method: "POST",
      body: JSON.stringify({ title: "   ", platform: "douyin" }),
    });
    check(emptyTitle.status === 400 && /标题/.test(emptyTitle.data.error), "空标题被 400 拒绝");

    const badPlatform = await request("/api/contents", {
      method: "POST",
      body: JSON.stringify({ title: "非法平台测试", platform: "weibo" }),
    });
    check(badPlatform.status === 400, "非法平台被 400 拒绝");

    const badDate = await request("/api/contents", {
      method: "POST",
      body: JSON.stringify({ title: "非法日期", platform: "douyin", status: "scheduled", scheduled_date: "2026-02-31" }),
    });
    check(badDate.status === 400 && /日期/.test(badDate.data.error), "不存在的日期被 400 拒绝");

    const created = await request("/api/contents", {
      method: "POST",
      body: JSON.stringify({
        title: "【接口冒烟】一条会被自动清理的测试内容",
        platform: "douyin",
        tags: ["接口测试", "自动清理"],
      }),
    });
    check(created.status === 201, "POST /api/contents 新建灵感返回 201");
    createdId = created.data.content.id;
    check(
      created.data.content.status === "idea" &&
        created.data.content.platform === "douyin" &&
        created.data.content.tags.length === 2 &&
        created.data.content.scheduled_date === null,
      "未传 status 时默认进入 idea，tags 原样返回数组",
    );
    const afterCreate = await request("/api/contents");
    check(afterCreate.data.contents.length === 9 && afterCreate.data.contents[0].id === createdId, "新灵感写入数据库并排在列表首位");

    const filtered = await request("/api/contents?platform=douyin&status=idea");
    check(
      filtered.status === 200 &&
        filtered.data.contents.length === 1 &&
        filtered.data.contents[0].id === createdId,
      "平台 + 状态组合筛选命中刚写入的数据",
    );

    console.log("\n[3] 编辑内容与状态流转（对应抽屉保存 / 拖拽落库）");
    const patched = await request(`/api/contents/${createdId}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: "【接口冒烟】已改写标题并进入写作",
        status: "writing",
        scheduled_date: testDate,
        tags: ["接口测试", "已排期"],
        script_body: "# 冒烟脚本\n\n- 第一段\n- 第二段",
      }),
    });
    check(patched.status === 200, "PATCH /api/contents/:id 返回 200");
    check(
      patched.data.content.status === "writing" &&
        patched.data.content.scheduled_date === testDate &&
        patched.data.content.tags.join(",") === "接口测试,已排期" &&
        patched.data.content.script_body.includes("冒烟脚本"),
      "标题、状态、排期、标签与 Markdown 脚本均已持久化",
    );

    const invalidPatch = await request(`/api/contents/${createdId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "archived" }),
    });
    check(invalidPatch.status === 400, "非法状态值被 400 拒绝");

    const missingPatch = await request("/api/contents/999999", {
      method: "PATCH",
      body: JSON.stringify({ status: "writing" }),
    });
    check(missingPatch.status === 404, "更新不存在的内容返回 404");

    const nonPublishedMetrics = await request(`/api/contents/${createdId}/metrics`, {
      method: "PUT",
      body: JSON.stringify({ views: 100, likes: 1, comments: 1, favorites: 1 }),
    });
    check(
      nonPublishedMetrics.status === 409 && /已发布/.test(nonPublishedMetrics.data.error),
      "未发布内容录入流量被 409 拒绝",
    );

    const published = await request(`/api/contents/${createdId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "published" }),
    });
    check(published.status === 200 && published.data.content.status === "published", "状态流转为 published 成功");

    const analyticsBeforeMetrics = (await request("/api/analytics")).data;
    check(
      analyticsBeforeMetrics.items.some(
        (item) => item.id === createdId && item.has_metrics === false && item.metrics.views === 0,
      ),
      "刚发布但未录入流量的内容以 0 值、has_metrics=false 出现在复盘中",
    );

    console.log("\n[4] 流量录入与聚合实时刷新");
    const badMetrics = await request(`/api/contents/${createdId}/metrics`, {
      method: "PUT",
      body: JSON.stringify({ views: -1, likes: 0, comments: 0, favorites: 0 }),
    });
    check(badMetrics.status === 400 && /负数|不小于 0/.test(badMetrics.data.error), "负数播放量被 400 拒绝");

    const floatMetrics = await request(`/api/contents/${createdId}/metrics`, {
      method: "PUT",
      body: JSON.stringify({ views: 1.5, likes: 0, comments: 0, favorites: 0 }),
    });
    check(floatMetrics.status === 400 && /整数/.test(floatMetrics.data.error), "小数播放量被 400 拒绝");

    const savedFirst = await request(`/api/contents/${createdId}/metrics`, {
      method: "PUT",
      body: JSON.stringify({ views: 1000, likes: 100, comments: 10, favorites: 50 }),
    });
    check(savedFirst.status === 200 && savedFirst.data.metrics.views === 1000, "首次录入流量返回 200 并回传数据");

    const analyticsFirst = (await request("/api/analytics")).data;
    check(
      analyticsFirst.summary.publishedCount === 5 &&
        analyticsFirst.summary.totalViews === 524020 &&
        analyticsFirst.summary.totalInteractions === 90238 &&
        analyticsFirst.summary.avgViews === 104804,
      "KPI 聚合实时更新：5 篇 / 524,020 播放 / 90,238 互动 / 平均 104,804",
      JSON.stringify(analyticsFirst.summary),
    );
    const douyinStat = analyticsFirst.platformStats.find((stat) => stat.platform === "douyin");
    check(
      douyinStat.count === 2 && douyinStat.totalViews === 239000 && douyinStat.avgViews === 119500,
      "平台对比统计正确：抖音 2 篇 / 平均 119,500",
      JSON.stringify(douyinStat),
    );
    const trendPoint = analyticsFirst.trend.find((point) => point.date === testDate);
    check(
      Boolean(trendPoint) && trendPoint.views === 1000 && trendPoint.count === 1 && trendPoint.date === testDate,
      "播放走势按新发布日期新增一个数据点",
    );
    check(analyticsFirst.items[0].id === createdId, "新发布内容按发布日期排在录入表首位");

    const savedSecond = await request(`/api/contents/${createdId}/metrics`, {
      method: "PUT",
      body: JSON.stringify({ views: 2500, likes: 220, comments: 30, favorites: 110 }),
    });
    check(savedSecond.status === 200, "重复保存同一内容流量返回 200（UPSERT）");

    const analyticsSecond = (await request("/api/analytics")).data;
    check(
      analyticsSecond.summary.publishedCount === 5 &&
        analyticsSecond.summary.totalViews === 525520 &&
        analyticsSecond.summary.totalInteractions === 90438 &&
        analyticsSecond.summary.avgViews === 105104,
      "第二次保存后聚合再次更新且没有重复计数：525,520 播放 / 90,438 互动",
      JSON.stringify(analyticsSecond.summary),
    );
    const updatedStat = analyticsSecond.platformStats.find((stat) => stat.platform === "douyin");
    check(updatedStat.count === 2 && updatedStat.avgViews === 120250, "平台平均播放随 UPSERT 更新为 120,250");

    console.log("\n[5] 删除与级联清理");
    const removed = await request(`/api/contents/${createdId}`, { method: "DELETE" });
    check(removed.status === 200 && removed.data.ok === true, "DELETE /api/contents/:id 返回 200");
    createdId = null;

    const missingDelete = await request("/api/contents/999999", { method: "DELETE" });
    check(missingDelete.status === 404, "重复删除不存在的内容返回 404");

    const finalContents = await request("/api/contents");
    const finalAnalytics = (await request("/api/analytics")).data;
    check(
      finalContents.data.contents.length === 8 &&
        finalAnalytics.items.length === 4 &&
        finalAnalytics.summary.totalViews === 523020 &&
        finalAnalytics.summary.totalInteractions === 90078 &&
        finalAnalytics.summary.avgViews === 130755,
      "清理后数据与初始状态完全一致（8 条内容 / 4 条已发布 / 523,020 播放）",
      JSON.stringify(finalAnalytics.summary),
    );

    console.log(`\nHTTP 接口冒烟测试全部通过：${passed} 项检查。`);
  } finally {
    if (createdId !== null) {
      try {
        const response = await request(`/api/contents/${createdId}`, { method: "DELETE" });
        if (response.status === 200) {
          console.log(`\n已清理测试数据 #${createdId}`);
        }
      } catch (error) {
        console.error(`清理测试数据 #${createdId} 失败：`, error.message);
      }
    }
  }
}

main().catch((error) => {
  console.error("\nHTTP 接口冒烟测试失败：", error);
  process.exit(1);
});
