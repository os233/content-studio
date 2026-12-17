#!/usr/bin/env node
/**
 * 浏览器端冒烟：用真实 Chrome 驱动三个页面，验证快速记灵感、抽屉编辑、Markdown 预览、
 * 拖拽流转、日历新建排期、流量行内保存与图表刷新，并在 finally 中清理所有测试数据。
 *
 * 用法：npm run ui:smoke
 * 可选环境变量：BASE_URL（默认 http://localhost:3000）、CHROME_PATH
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const PREVIEW_DIR = path.resolve(".preview");

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);

let passed = 0;
function check(condition, message, detail = "") {
  if (!condition) {
    throw new Error(`断言失败：${message}${detail ? `（${detail}）` : ""}`);
  }
  passed += 1;
  console.log(`  ✓ ${message}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(condition, message, timeout = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = await condition();
    if (value) {
      return value;
    }
    await sleep(150);
  }
  throw new Error(`等待超时：${message}`);
}

async function api(pathname, options = {}) {
  const response = await fetch(`${BASE_URL}${pathname}`, {
    ...options,
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`API ${options.method || "GET"} ${pathname} -> ${response.status}: ${data?.error || ""}`);
  }
  return data;
}

function formatKpi(value) {
  if (Math.abs(value) >= 1_000_000) {
    return value >= 10_000 ? `${(value / 10_000).toFixed(1).replace(/\.0$/, "")}万` : String(value);
  }
  return new Intl.NumberFormat("zh-CN").format(value);
}

function localDateKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function main() {
  const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (!executablePath) {
    throw new Error("未找到 Chrome / Edge 可执行文件，请通过 CHROME_PATH 指定浏览器路径");
  }
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  console.log(`目标服务：${BASE_URL}`);
  console.log(`浏览器：${executablePath}`);

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  const metricsRestore = [];
  const today = new Date();

  try {
    // ------------------------------------------------------------------
    console.log("\n[1] 选题看板：快速记灵感 → 抽屉编辑 → 预览 → 保存");
    await page.goto(`${BASE_URL}/pipeline`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "选题与制作", level: 1 }).waitFor();
    await page.locator('section[aria-label^="灵感池列"] article').first().waitFor();
    check(
      (await page.locator("section[aria-label] article").count()) === 8,
      "看板首屏渲染 8 张示例内容卡片",
    );

    const ideaTitle = "【UI冒烟】拖动与抽屉测试";
    const editedTitle = `${ideaTitle}（已编辑）`;
    await page.getByLabel("快速记录选题灵感").fill(ideaTitle);
    await page.getByLabel("快速记录选题灵感").press("Enter");
    const ideaColumn = page.locator('section[aria-label^="灵感池列"]');
    await ideaColumn.getByText(ideaTitle, { exact: true }).waitFor();
    check(true, "顶部输入框回车后，新灵感出现在「灵感池」列");

    const listAfterCreate = await api("/api/contents");
    const ideaItem = listAfterCreate.contents.find((item) => item.title === ideaTitle);
    check(
      Boolean(ideaItem) && ideaItem.status === "idea" && ideaItem.platform === "xiaohongshu",
      "新灵感已真实写入 SQLite（idea / 小红书）",
    );

    await ideaColumn.getByText(ideaTitle, { exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await dialog.locator("#content-title").fill(editedTitle);
    await dialog.locator("#content-script").fill("# 测试脚本\n\n## 开头钩子\n\n- **加粗**要点\n- 第二个要点\n\n> 一句引用");
    await dialog.getByRole("tab", { name: "预览" }).click();
    await dialog.locator(".md-preview h1").waitFor();
    check(
      (await dialog.locator(".md-preview h1").textContent()) === "测试脚本" &&
        (await dialog.locator(".md-preview h2").textContent()) === "开头钩子" &&
        (await dialog.locator(".md-preview strong").first().textContent()) === "加粗",
      "抽屉预览正确渲染 Markdown 标题、列表、加粗与引用",
    );
    await page.screenshot({ path: path.join(PREVIEW_DIR, "drawer.png") });
    await dialog.getByRole("button", { name: "保存修改", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await ideaColumn.getByText(editedTitle, { exact: true }).waitFor();
    check(true, "保存后抽屉关闭，卡片标题即时更新");

    const listAfterEdit = await api("/api/contents");
    const editedItem = listAfterEdit.contents.find((item) => item.id === ideaItem.id);
    check(
      editedItem.title === editedTitle &&
        editedItem.script_body.includes("## 开头钩子") &&
        editedItem.updated_at !== ideaItem.updated_at,
      "标题、Markdown 脚本与更新时间已写入数据库",
    );

    // ------------------------------------------------------------------
    console.log("\n[2] 看板拖拽：灵感池 → 撰写中");
    const card = page.locator('section[aria-label^="灵感池列"] article').filter({ hasText: editedTitle });
    const targetColumn = page.locator('section[aria-label^="撰写中列"]');
    const sourceBox = await card.boundingBox();
    const targetBox = await targetColumn.boundingBox();
    if (!sourceBox || !targetBox) {
      throw new Error("无法获取拖拽源或目标列的坐标");
    }
    await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + 30);
    await page.mouse.down();
    await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + 54, { steps: 6 });
    await sleep(150);
    await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 300, { steps: 20 });
    await sleep(300);
    await page.screenshot({ path: path.join(PREVIEW_DIR, "dragging.png") });
    await page.mouse.up();

    await waitFor(
      async () => (await targetColumn.locator("article").filter({ hasText: editedTitle }).count()) === 1,
      "卡片应出现在「撰写中」列",
    );
    const movedItem = await waitFor(async () => {
      const data = await api("/api/contents");
      const item = data.contents.find((entry) => entry.id === ideaItem.id);
      return item?.status === "writing" ? item : null;
    }, "接口中状态应更新为 writing");
    check(movedItem.status === "writing", "真实鼠标拖拽后，状态变更为 writing 并落库");
    check(
      (await page.locator('section[aria-label^="灵感池列"] article').filter({ hasText: editedTitle }).count()) === 0,
      "卡片已离开「灵感池」列",
    );

    // ------------------------------------------------------------------
    console.log("\n[3] 发布日历：点击空白日期新建排期 → 日历卡片回显");
    await page.goto(`${BASE_URL}/calendar`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "发布日历", level: 1 }).waitFor();
    await page.locator('[role="gridcell"]').first().waitFor();
    const monthPrefix = localDateKey(today).slice(0, 7);
    const cellLabels = await page.locator('[role="gridcell"]').evaluateAll((cells) =>
      cells.map((cell) => cell.getAttribute("aria-label") || ""),
    );
    const emptyLabel = cellLabels.find(
      (label) => label.startsWith(`${monthPrefix}-`) && label.includes("，0 项内容"),
    );
    if (!emptyLabel) {
      throw new Error("当前月份找不到空白日期格");
    }
    const targetDate = emptyLabel.slice(0, 10);
    const blankCell = page.locator(`[role="gridcell"][aria-label^="${targetDate}，"]`);
    await blankCell.click();

    const calendarDialog = page.getByRole("dialog");
    await calendarDialog.waitFor();
    check(
      (await calendarDialog.locator("#content-date").inputValue()) === targetDate,
      `点击空白日期 ${targetDate} 后，新建抽屉自动带入排期日期`,
    );
    const calendarTitle = "【UI冒烟】日历新建排期";
    await calendarDialog.locator("#content-title").fill(calendarTitle);
    await calendarDialog.getByRole("button", { name: "B站", exact: true }).click();
    await calendarDialog.getByRole("button", { name: "创建内容", exact: true }).click();
    await calendarDialog.waitFor({ state: "hidden" });

    const createdCalendarCell = page.locator('[role="gridcell"]').filter({ hasText: calendarTitle });
    await createdCalendarCell.waitFor();
    check(true, "新建内容以平台色标 + 标题回显在对应日期格中");

    const calendarContents = (await api("/api/contents")).contents;
    const calendarItem = calendarContents.find((item) => item.title === calendarTitle);
    check(
      Boolean(calendarItem) &&
        calendarItem.status === "scheduled" &&
        calendarItem.platform === "bilibili" &&
        calendarItem.scheduled_date === targetDate,
      "日历新建写入数据库：scheduled / bilibili / 指定日期",
    );

    await createdCalendarCell.locator("button").filter({ hasText: calendarTitle }).click();
    const editDialog = page.getByRole("dialog");
    await editDialog.waitFor();
    check(
      (await editDialog.locator("#content-title").inputValue()) === calendarTitle &&
        (await editDialog.locator("#content-date").inputValue()) === targetDate,
      "点击日历卡片可打开编辑抽屉，并回填标题与排期日期",
    );
    await editDialog.getByRole("button", { name: "关闭编辑抽屉" }).click();
    await editDialog.waitFor({ state: "hidden" });

    // ------------------------------------------------------------------
    console.log("\n[4] 流量复盘：图表渲染 → 行内编辑保存 → KPI / 图表刷新 → 还原");
    await page.goto(`${BASE_URL}/analytics`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "流量复盘", level: 1 }).waitFor();
    await page.getByRole("columnheader", { name: "播放 / 阅读" }).waitFor();
    await page.locator(".recharts-surface").first().waitFor();
    await page.locator("tbody tr").first().waitFor();

    const analyticsBefore = await api("/api/analytics");
    check(
      (await page.locator(".recharts-surface").count()) >= 2,
      "流量走势与平台对比两张 Recharts 图表均已挂载",
    );
    const chartShapeCounts = await page.evaluate(() => ({
      areaCurves: document.querySelectorAll(".recharts-area-curve").length,
      bars: document.querySelectorAll(".recharts-bar-rectangle").length,
    }));
    check(
      chartShapeCounts.areaCurves >= 1 && chartShapeCounts.bars >= 5,
      "图表实际绘制出播放走势曲线与平台柱状图",
      JSON.stringify(chartShapeCounts),
    );

    const targetItem = analyticsBefore.items[0];
    metricsRestore.push({
      id: targetItem.id,
      metrics: {
        views: targetItem.metrics.views,
        likes: targetItem.metrics.likes,
        comments: targetItem.metrics.comments,
        favorites: targetItem.metrics.favorites,
      },
    });
    const row = page.locator("tbody tr").filter({ hasText: targetItem.title }).first();
    const viewsInput = row.locator('input[aria-label$="播放/阅读量"]');
    const newViews = targetItem.metrics.views + 1234;

    await viewsInput.fill(String(newViews));
    const saveButton = row.getByRole("button", { name: "保存", exact: true });
    await saveButton.waitFor();
    await saveButton.click();
    await page.getByText("数据已保存，图表已更新").waitFor();
    await row.getByText("已同步").waitFor();

    const analyticsAfterSave = await api("/api/analytics");
    check(
      analyticsAfterSave.summary.totalViews === analyticsBefore.summary.totalViews + 1234 &&
        analyticsAfterSave.items.find((item) => item.id === targetItem.id).metrics.views === newViews,
      "行内保存后，数据库总播放量精确 +1234 且无重复计数",
    );
    const kpiCard = page.locator('section[aria-label="核心数据概览"] > div').filter({ hasText: "总阅读 / 播放量" });
    await waitFor(async () => {
      const text = (await kpiCard.textContent()) || "";
      return text.replace(/\s+/g, "").includes(formatKpi(analyticsAfterSave.summary.totalViews).replace(/\s+/g, ""));
    }, "KPI 总播放量文本应刷新为新值");
    check(true, "保存后 KPI 卡片总播放量即时刷新");

    const chartsAfterSave = await page.evaluate(() => ({
      areaCurves: document.querySelectorAll(".recharts-area-curve").length,
      bars: document.querySelectorAll(".recharts-bar-rectangle").length,
    }));
    check(
      chartsAfterSave.areaCurves >= 1 && chartsAfterSave.bars >= 5,
      "保存并重新拉取聚合后，图表仍正常绘制（已刷新）",
      JSON.stringify(chartsAfterSave),
    );

    // 还原示例数据，保证交付时 4 条已发布内容的演示数值不变
    await viewsInput.fill(String(targetItem.metrics.views));
    await row.getByRole("button", { name: "保存", exact: true }).click();
    await row.getByText("已同步").waitFor();
    const analyticsRestored = await api("/api/analytics");
    check(
      analyticsRestored.summary.totalViews === analyticsBefore.summary.totalViews,
      "在界面中把播放量改回原值并保存，聚合恢复为 523,020",
    );
    metricsRestore.length = 0;

    // ------------------------------------------------------------------
    console.log("\n[5] 清理测试数据");
    const cleanupList = await api("/api/contents");
    const leftovers = cleanupList.contents.filter((item) => item.title.startsWith("【UI冒烟】"));
    for (const item of leftovers) {
      await api(`/api/contents/${item.id}`, { method: "DELETE" });
    }
    check(true, `已删除 ${leftovers.length} 条 UI 测试内容`);

    const finalContents = (await api("/api/contents")).contents;
    const finalAnalytics = await api("/api/analytics");
    check(
      finalContents.length === 8 &&
        finalContents.every((item) => !item.title.startsWith("【UI冒烟】")) &&
        finalAnalytics.summary.publishedCount === 4 &&
        finalAnalytics.summary.totalViews === 523020,
      "清理后恢复为 8 条示例内容 / 4 条已发布 / 523,020 播放",
    );

    console.log(`\n浏览器端冒烟测试全部通过：${passed} 项检查。`);
  } catch (error) {
    try {
      await page.screenshot({ path: path.join(PREVIEW_DIR, "ui-failure.png"), fullPage: false });
      console.error("失败截图：", path.join(PREVIEW_DIR, "ui-failure.png"));
    } catch {
      // 截图失败不覆盖原始错误
    }
    throw error;
  } finally {
    // 先恢复被界面测试改动的示例流量数据（若尚未还原）
    for (const entry of metricsRestore) {
      try {
        await api(`/api/contents/${entry.id}/metrics`, {
          method: "PUT",
          body: JSON.stringify(entry.metrics),
        });
      } catch (error) {
        console.error(`恢复内容 #${entry.id} 流量数据失败：`, error.message);
      }
    }
    // 再清理所有【UI冒烟】测试内容
    try {
      const list = await api("/api/contents");
      for (const item of list.contents.filter((entry) => entry.title.startsWith("【UI冒烟】"))) {
        await api(`/api/contents/${item.id}`, { method: "DELETE" });
      }
    } catch (error) {
      console.error("清理 UI 测试数据失败：", error.message);
    }
    await browser.close();
  }
}

main().catch((error) => {
  console.error("\n浏览器端冒烟测试失败：", error);
  process.exit(1);
});
