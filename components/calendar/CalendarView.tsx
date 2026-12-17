"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
} from "lucide-react";
import { ContentDrawer, type DrawerState } from "@/components/ContentDrawer";
import { PlatformDot } from "@/components/PlatformBadge";
import { useToast } from "@/components/ToastProvider";
import { apiRequest, getErrorMessage } from "@/lib/client-api";
import {
  PLATFORM_META,
  PLATFORMS,
  STATUS_META,
  STATUS_ORDER,
} from "@/lib/constants";
import { buildMonthGrid, toDateKey } from "@/lib/date";
import type { Content } from "@/lib/types";

const WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"];

interface Cursor {
  year: number;
  month: number;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function CalendarView() {
  const toast = useToast();
  const [contents, setContents] = useState<Content[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [today, setToday] = useState("");
  const [drawer, setDrawer] = useState<DrawerState | null>(null);

  const loadContents = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await apiRequest<{ contents: Content[] }>("/api/contents");
      setContents(data.contents);
    } catch (error) {
      setContents(null);
      setLoadError(getErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
    setToday(toDateKey(now));
    void loadContents();
  }, [loadContents]);

  const cells = useMemo(
    () => (cursor ? buildMonthGrid(cursor.year, cursor.month) : []),
    [cursor],
  );

  const itemsByDate = useMemo(() => {
    const map = new Map<string, Content[]>();
    for (const item of contents ?? []) {
      if (!item.scheduled_date) {
        continue;
      }
      const list = map.get(item.scheduled_date) ?? [];
      list.push(item);
      map.set(item.scheduled_date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const orderDiff =
          STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
        return orderDiff !== 0 ? orderDiff : a.id - b.id;
      });
    }
    return map;
  }, [contents]);

  const monthPrefix = cursor ? `${cursor.year}-${pad(cursor.month + 1)}` : "";
  const monthCount = (contents ?? []).filter((item) =>
    item.scheduled_date?.startsWith(monthPrefix),
  ).length;

  function shiftMonth(delta: number) {
    setCursor((prev) => {
      if (!prev) {
        return prev;
      }
      const next = new Date(prev.year, prev.month + delta, 1, 12);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  function goToday() {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
    setToday(toDateKey(now));
  }

  function quickCreateDate(): string {
    const now = new Date();
    const todayValue = toDateKey(now);
    if (!cursor) {
      return todayValue;
    }
    const prefix = `${cursor.year}-${pad(cursor.month + 1)}`;
    // 正在查看当前月时默认今天，查看其它月份时默认该月 1 号
    return todayValue.startsWith(prefix) ? todayValue : `${prefix}-01`;
  }

  function openCreateForDate(dateKey?: string) {
    setDrawer({
      mode: "create",
      defaults: {
        scheduled_date: dateKey ?? quickCreateDate(),
        status: "scheduled",
        platform: "xiaohongshu",
      },
    });
  }

  function handleSaved(content: Content, mode: "create" | "edit") {
    setContents((prev) => {
      const list = prev ?? [];
      if (mode === "create") {
        return [content, ...list.filter((item) => item.id !== content.id)];
      }
      return list.map((item) => (item.id === content.id ? content : item));
    });
  }

  function handleDeleted(id: number) {
    setContents((prev) => (prev ? prev.filter((item) => item.id !== id) : prev));
  }

  function handleCellKeyDown(
    event: KeyboardEvent<HTMLDivElement>,
    dateKey: string,
  ) {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCreateForDate(dateKey);
    }
  }

  const isLoading = cursor === null || (contents === null && !loadError);

  return (
    <div className="animate-fade-up">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-eyebrow">CALENDAR</p>
          <h1 className="page-title">发布日历</h1>
          <p className="page-subtitle">
            把内容放进具体的日子里。点击空白日期快速新建排期，点击卡片即可编辑。
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1.5 text-[12px] text-muted md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-clay" />
            本月 {cursor ? monthCount : "—"} 项排期
          </span>
          <button
            type="button"
            onClick={() => openCreateForDate()}
            className="btn-primary h-10"
          >
            <Plus size={16} />
            新建排期
          </button>
        </div>
      </header>

      {loadError ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-line bg-white px-6 py-16 text-center shadow-card">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FBEFEC] text-[#B84A3A]">
            <AlertCircle size={20} />
          </span>
          <h2 className="mt-3.5 text-[15px] font-semibold text-ink">日历加载失败</h2>
          <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadContents()}
            className="btn-secondary mt-4 h-9 px-4"
          >
            <RefreshCw size={14} />
            重新加载
          </button>
        </div>
      ) : isLoading || !cursor ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-4 sm:px-5">
            <div className="skeleton h-7 w-36" />
            <div className="flex items-center gap-1.5">
              <div className="skeleton h-9 w-9 rounded-xl" />
              <div className="skeleton h-9 w-20 rounded-xl" />
              <div className="skeleton h-9 w-9 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-line bg-[#FBFAF7]">
            {WEEKDAY_LABELS.map((label) => (
              <div key={label} className="py-2.5 text-center text-[11.5px] text-muted">
                {label}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 35 }).map((_, index) => (
              <div
                key={index}
                className="min-h-[112px] border-b border-r border-[#EEEAE2] p-3"
              >
                <div className="skeleton h-4 w-6 rounded-full" />
                {index % 4 === 0 ? (
                  <div className="skeleton mt-3 h-6 w-full rounded-lg" />
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          {/* 日历工具栏 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="flex items-baseline gap-3">
              <h2 className="text-[23px] font-semibold leading-none tracking-[-0.03em] text-ink">
                {cursor.year} 年 {cursor.month + 1} 月
              </h2>
              <span className="text-[12px] text-muted">{monthCount} 项排期</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="上个月"
                onClick={() => shiftMonth(-1)}
                className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-[#6F6A60] transition hover:border-[#D2CBBD] hover:bg-[#FBFAF7] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
              >
                <ChevronLeft size={17} />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="h-9 rounded-xl border border-line bg-white px-3.5 text-[12.5px] font-medium text-ink transition hover:border-[#D2CBBD] hover:bg-[#FBFAF7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
              >
                回到今天
              </button>
              <button
                type="button"
                aria-label="下个月"
                onClick={() => shiftMonth(1)}
                className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white text-[#6F6A60] transition hover:border-[#D2CBBD] hover:bg-[#FBFAF7] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>

          <p className="bg-[#FBFAF7] px-4 pt-2.5 text-[11px] text-[#938D82] sm:hidden">
            左右滑动查看完整月历 · 点击空白日期新建排期
          </p>

          {/* 月视图：小屏横向滚动，保持单元格可读宽度 */}
          <div className="nice-scroll overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 border-b border-line bg-[#FBFAF7]">
                {WEEKDAY_LABELS.map((label, index) => (
                  <div
                    key={label}
                    className={`px-2 py-2.5 text-center text-[11.5px] font-medium tracking-[0.08em] ${
                      index >= 5 ? "text-[#B07355]" : "text-[#8A8479]"
                    }`}
                  >
                    {label}
                  </div>
                ))}
              </div>

              <div
                role="grid"
                aria-label={`${cursor.year} 年 ${cursor.month + 1} 月日历`}
                className="grid grid-cols-7"
              >
                {cells.map((cell) => {
                  const dayItems = itemsByDate.get(cell.key) ?? [];
                  const isToday = cell.key === today;

                  return (
                    <div
                      key={cell.key}
                      role="gridcell"
                      tabIndex={0}
                      aria-label={`${cell.key}，${dayItems.length} 项内容，按回车新建当天排期`}
                      onClick={() => openCreateForDate(cell.key)}
                      onKeyDown={(event) => handleCellKeyDown(event, cell.key)}
                      className={`group relative min-h-[132px] cursor-pointer border-b border-r border-[#EEEAE2] p-1.5 outline-none transition-colors duration-100 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40 sm:p-2 [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0 ${
                        cell.inCurrentMonth
                          ? "bg-white hover:bg-[#FBFAF5]"
                          : "bg-[#FAF9F5] hover:bg-[#F5F2EC]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`grid h-6 w-6 place-items-center rounded-full text-[12px] font-medium tabular-nums ${
                            isToday
                              ? "bg-ink font-semibold text-[#FBF7EF] shadow-sm"
                              : cell.inCurrentMonth
                                ? "text-[#44413B]"
                                : "text-[#B4AEA2]"
                          }`}
                        >
                          {cell.day}
                        </span>
                        <span
                          aria-hidden="true"
                          className="grid h-5 w-5 place-items-center rounded-md text-[#A19B8F] opacity-0 transition group-hover:bg-white group-hover:opacity-100 group-hover:shadow-sm"
                        >
                          <Plus size={13} />
                        </span>
                      </div>

                      {dayItems.length > 0 ? (
                        <div className="calendar-cell-items mt-1 flex max-h-[90px] flex-col gap-1 overflow-y-auto pr-0.5">
                          {dayItems.map((item) => {
                            const meta = PLATFORM_META[item.platform];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                title={`${meta.label} · ${STATUS_META[item.status].label} · ${item.title}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setDrawer({ mode: "edit", content: item });
                                }}
                                className="flex w-full shrink-0 items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                                style={{
                                  backgroundColor: meta.soft,
                                  borderColor: meta.border,
                                  color: meta.text,
                                }}
                              >
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: meta.color }}
                                />
                                <span className="min-w-0 flex-1 truncate text-[11px] font-medium leading-[1.45]">
                                  {item.title}
                                </span>
                                {item.status === "published" ? (
                                  <CheckCircle2 size={11} className="shrink-0 opacity-70" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-2 hidden justify-center opacity-0 transition-opacity group-hover:opacity-100 sm:flex">
                          <span className="text-[10.5px] text-[#B2ACA0]">
                            点击添加排期
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 平台图例 */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-[#FBFAF7] px-4 py-3 text-[11.5px] text-[#8C867B] sm:px-5">
            <span className="font-medium text-[#716C62]">平台图例</span>
            {PLATFORMS.map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                <PlatformDot platform={item} className="h-1.5 w-1.5" />
                {PLATFORM_META[item].label}
              </span>
            ))}
            <span className="ml-auto inline-flex items-center gap-1.5">
              <CheckCircle2 size={12} />
              为已发布内容
            </span>
          </div>
        </section>
      )}

      {drawer ? (
        <ContentDrawer
          state={drawer}
          onClose={() => setDrawer(null)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      ) : null}
    </div>
  );
}
