"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  ChartColumn,
  Check,
  Clock,
  Eye,
  Heart,
  Loader2,
  RefreshCw,
  Save,
  Send,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { PlatformBadge } from "@/components/PlatformBadge";
import { useToast } from "@/components/ToastProvider";
import { apiRequest, getErrorMessage } from "@/lib/client-api";
import { PLATFORM_META } from "@/lib/constants";
import { formatDotDate } from "@/lib/date";
import { formatAxisNumber, formatKpiNumber, formatNumber } from "@/lib/format";
import type {
  AnalyticsResponse,
  PublishedAnalyticsItem,
} from "@/lib/types";

type MetricKey = "views" | "likes" | "comments" | "favorites";
type MetricDraft = Record<MetricKey, string>;

const METRIC_FIELDS: ReadonlyArray<{
  key: MetricKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "views", label: "播放/阅读量", shortLabel: "播放" },
  { key: "likes", label: "点赞数", shortLabel: "点赞" },
  { key: "comments", label: "评论数", shortLabel: "评论" },
  { key: "favorites", label: "收藏数", shortLabel: "收藏" },
];

const MAX_METRIC_VALUE = 9_999_999_999;

function draftFromItem(item: PublishedAnalyticsItem): MetricDraft {
  return {
    views: String(item.metrics.views),
    likes: String(item.metrics.likes),
    comments: String(item.metrics.comments),
    favorites: String(item.metrics.favorites),
  };
}

function parseDraftNumber(raw: string): number {
  const value = Number(raw === "" ? 0 : raw);
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(MAX_METRIC_VALUE, Math.max(0, Math.trunc(value)));
}

function draftToPayload(draft: MetricDraft): Record<MetricKey, number> {
  return {
    views: parseDraftNumber(draft.views),
    likes: parseDraftNumber(draft.likes),
    comments: parseDraftNumber(draft.comments),
    favorites: parseDraftNumber(draft.favorites),
  };
}

function isDraftDirty(
  draft: MetricDraft | undefined,
  item: PublishedAnalyticsItem,
): boolean {
  if (!draft) {
    return false;
  }
  return METRIC_FIELDS.some(
    (field) => parseDraftNumber(draft[field.key]) !== item.metrics[field.key],
  );
}

/** 刷新数据时只保留仍然 dirty 的草稿，避免覆盖用户尚未保存的输入。 */
function pruneDrafts(
  previous: Record<number, MetricDraft>,
  fresh: AnalyticsResponse,
): Record<number, MetricDraft> {
  const byId = new Map(fresh.items.map((item) => [item.id, item]));
  const next: Record<number, MetricDraft> = {};
  for (const [key, draft] of Object.entries(previous)) {
    const id = Number(key);
    const item = byId.get(id);
    if (item && isDraftDirty(draft, item)) {
      next[id] = draft;
    }
  }
  return next;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "刚刚";
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const TOOLTIP_STYLE = {
  backgroundColor: "#FFFEFB",
  border: "1px solid #E5E0D6",
  borderRadius: "12px",
  boxShadow: "0 14px 32px -14px rgba(35, 34, 30, 0.28)",
  padding: "10px 12px",
  fontSize: "12px",
};

const TOOLTIP_LABEL_STYLE = {
  color: "#8B857A",
  fontSize: "11px",
  marginBottom: "4px",
};

function KpiCard({
  label,
  value,
  suffix,
  hint,
  exact,
  icon: Icon,
  tone,
  toneColor,
}: {
  label: string;
  value: string;
  suffix?: string;
  hint: string;
  exact: string;
  icon: LucideIcon;
  tone: string;
  toneColor: string;
}) {
  return (
    <div
      title={exact}
      className="rounded-2xl border border-line bg-white p-5 shadow-card transition-shadow duration-200 hover:shadow-[0_12px_30px_-18px_rgba(35,34,30,0.28)]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px]"
          style={{ backgroundColor: tone, color: toneColor }}
        >
          <Icon size={15} strokeWidth={2} />
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="text-[31px] font-semibold leading-none tracking-[-0.035em] text-ink tabular-nums">
          {value}
        </span>
        {suffix ? (
          <span className="text-[12px] font-medium text-muted">{suffix}</span>
        ) : null}
      </div>
      <p className="mt-3.5 truncate text-[11.5px] leading-none text-[#989286]">
        {hint}
      </p>
    </div>
  );
}

function ChartEmptyState({
  title,
  hint,
}: {
  title: string;
  hint: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#E1DCD2] bg-[#FBFAF7] px-5 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[#A39C90] shadow-sm">
        <ChartColumn size={18} />
      </span>
      <p className="mt-3 text-[13px] font-medium text-[#706B61]">{title}</p>
      <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-[#9D978C]">
        {hint}
      </p>
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-line bg-white p-5 shadow-card"
          >
            <div className="flex items-center justify-between">
              <div className="skeleton h-3.5 w-24" />
              <div className="skeleton h-8 w-8 rounded-[10px]" />
            </div>
            <div className="skeleton mt-4 h-8 w-28" />
            <div className="skeleton mt-4 h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <div className="skeleton h-5 w-28" />
          <div className="skeleton mt-2 h-3 w-52" />
          <div className="skeleton mt-6 h-[270px] w-full rounded-xl" />
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <div className="skeleton h-5 w-28" />
          <div className="skeleton mt-2 h-3 w-48" />
          <div className="skeleton mt-6 h-[270px] w-full rounded-xl" />
        </div>
      </div>
      <div className="mt-4 rounded-2xl border border-line bg-white p-5 shadow-card">
        <div className="skeleton h-5 w-48" />
        <div className="skeleton mt-2 h-3 w-72" />
        <div className="skeleton mt-5 h-[220px] w-full rounded-xl" />
      </div>
    </>
  );
}

export function AnalyticsView() {
  const toast = useToast();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, MetricDraft>>({});
  const [savingIds, setSavingIds] = useState<number[]>([]);
  const [savingAll, setSavingAll] = useState(false);

  const loadInitial = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await apiRequest<AnalyticsResponse>("/api/analytics");
      setData(response);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const busy = savingAll || savingIds.length > 0;

  async function handleRefresh() {
    if (refreshing || busy) {
      return;
    }
    setRefreshing(true);
    try {
      const fresh = await apiRequest<AnalyticsResponse>("/api/analytics");
      setData(fresh);
      setDrafts((prev) => pruneDrafts(prev, fresh));
      toast.success("数据已刷新");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setRefreshing(false);
    }
  }

  function updateDraft(
    item: PublishedAnalyticsItem,
    field: MetricKey,
    raw: string,
  ) {
    if (raw.length > 13) {
      return;
    }
    setDrafts((prev) => {
      const current = prev[item.id] ?? draftFromItem(item);
      return {
        ...prev,
        [item.id]: { ...current, [field]: raw },
      };
    });
  }

  function handleMetricBlur(item: PublishedAnalyticsItem) {
    setDrafts((prev) => {
      const draft = prev[item.id];
      if (!draft || isDraftDirty(draft, item)) {
        return prev;
      }
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
  }

  async function persistRows(ids: number[]) {
    if (ids.length === 0 || busy || !data) {
      return;
    }
    const targets = ids
      .map((id) => data.items.find((item) => item.id === id))
      .filter((item): item is PublishedAnalyticsItem => Boolean(item));
    if (targets.length === 0) {
      return;
    }

    const isBulk = targets.length > 1;
    if (isBulk) {
      setSavingAll(true);
    }
    setSavingIds((prev) => Array.from(new Set([...prev, ...ids])));

    try {
      for (const item of targets) {
        const draft = drafts[item.id] ?? draftFromItem(item);
        await apiRequest<{ metrics: unknown }>(`/api/contents/${item.id}/metrics`, {
          method: "PUT",
          body: JSON.stringify(draftToPayload(draft)),
        });
      }
      const fresh = await apiRequest<AnalyticsResponse>("/api/analytics");
      setData(fresh);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          delete next[id];
        }
        return pruneDrafts(next, fresh);
      });
      toast.success(
        isBulk
          ? `已保存 ${targets.length} 条数据，图表已更新`
          : "数据已保存，图表已更新",
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
      // 批量保存中途失败时，重新拉取以保证界面与已落库的数据一致；失败行草稿继续保留
      try {
        const fresh = await apiRequest<AnalyticsResponse>("/api/analytics");
        setData(fresh);
        setDrafts((prev) => pruneDrafts(prev, fresh));
      } catch {
        // 保留当前界面数据，等待用户重试
      }
    } finally {
      setSavingIds((prev) => prev.filter((id) => !ids.includes(id)));
      setSavingAll(false);
    }
  }

  const dirtyIds = data
    ? data.items
        .filter((item) => isDraftDirty(drafts[item.id], item))
        .map((item) => item.id)
    : [];
  const dirtyCount = dirtyIds.length;

  const summary = data?.summary;
  const latestTrend = data?.trend[data.trend.length - 1];

  return (
    <div className="animate-fade-up">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-eyebrow">ANALYTICS</p>
          <h1 className="page-title">流量复盘</h1>
          <p className="page-subtitle">
            把每一次发布的数据，变成下一次选题与排期的依据。
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {data ? (
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-white/70 px-3 py-1.5 text-[12px] text-muted lg:inline-flex">
              <Clock size={12} />
              更新于 {formatUpdatedAt(data.generatedAt)}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={!data || refreshing || busy}
            className="btn-secondary h-10 px-3.5"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "刷新中…" : "刷新数据"}
          </button>
        </div>
      </header>

      {loadError && !data ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-line bg-white px-6 py-16 text-center shadow-card">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FBEFEC] text-[#B84A3A]">
            <AlertCircle size={20} />
          </span>
          <h2 className="mt-3.5 text-[15px] font-semibold text-ink">复盘数据加载失败</h2>
          <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadInitial()}
            className="btn-secondary mt-4 h-9 px-4"
          >
            <RefreshCw size={14} />
            重新加载
          </button>
        </div>
      ) : !data || !summary ? (
        <AnalyticsSkeleton />
      ) : (
        <>
          {/* KPI 卡片 */}
          <section
            aria-label="核心数据概览"
            className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiCard
              label="累计发布篇数"
              value={formatNumber(summary.publishedCount)}
              suffix="篇"
              hint="全部已发布内容"
              exact={`已发布内容共 ${formatNumber(summary.publishedCount)} 篇`}
              icon={Send}
              tone="#EEF4F1"
              toneColor="#2F5B4F"
            />
            <KpiCard
              label="总阅读 / 播放量"
              value={formatKpiNumber(summary.totalViews)}
              hint={`精确值 ${formatNumber(summary.totalViews)}`}
              exact={`总播放量 ${formatNumber(summary.totalViews)} 次`}
              icon={Eye}
              tone="#EBF5F9"
              toneColor="#1C7E9A"
            />
            <KpiCard
              label="总互动数"
              value={formatKpiNumber(summary.totalInteractions)}
              hint={`赞 ${formatNumber(summary.totalLikes)} · 评 ${formatNumber(summary.totalComments)} · 藏 ${formatNumber(summary.totalFavorites)}`}
              exact={`点赞 ${formatNumber(summary.totalLikes)} + 评论 ${formatNumber(summary.totalComments)} + 收藏 ${formatNumber(summary.totalFavorites)} = ${formatNumber(summary.totalInteractions)}`}
              icon={Heart}
              tone="#FCEEF2"
              toneColor="#C43F66"
            />
            <KpiCard
              label="平均单篇播放量"
              value={formatKpiNumber(summary.avgViews)}
              hint={`总播放 ÷ ${formatNumber(summary.publishedCount)} 篇已发布`}
              exact={`平均单篇播放量 ${formatNumber(summary.avgViews)} 次（四舍五入取整）`}
              icon={TrendingUp}
              tone="#FAF2E5"
              toneColor="#A5731F"
            />
          </section>

          {/* 图表区 */}
          <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.45fr_1fr]">
            {/* 播放走势 */}
            <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    播放量走势
                  </h3>
                  <p className="mt-1 text-[12px] text-muted">
                    按发布日期汇总近期已发布内容的播放表现
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-line bg-[#FBFAF7] px-2.5 py-1 text-[11px] text-muted">
                  近 {data.trend.length} 个发布日
                </span>
              </div>

              <div className="mt-4 h-[288px] w-full">
                {data.trend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.trend}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient
                          id="contentStudioViews"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#2F5B4F" stopOpacity={0.24} />
                          <stop offset="100%" stopColor="#2F5B4F" stopOpacity={0.015} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        vertical={false}
                        stroke="#EEEAE2"
                        strokeDasharray="3 6"
                      />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#8B857A", fontSize: 11.5 }}
                        dy={8}
                        minTickGap={18}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        width={54}
                        tick={{ fill: "#8B857A", fontSize: 11.5 }}
                        tickFormatter={(value) => formatAxisNumber(Number(value))}
                      />
                      <Tooltip
                        cursor={{ stroke: "#CFC8BA", strokeDasharray: "4 4" }}
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={TOOLTIP_LABEL_STYLE}
                        itemStyle={{ color: "#23221E", fontWeight: 600, padding: 0 }}
                        labelFormatter={(label) => `${String(label)} 发布`}
                        formatter={(value) => [
                          `${formatNumber(Number(value))} 次`,
                          "播放量",
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="views"
                        stroke="#2F5B4F"
                        strokeWidth={2.4}
                        fill="url(#contentStudioViews)"
                        isAnimationActive={false}
                        dot={{
                          r: 3.5,
                          fill: "#2F5B4F",
                          stroke: "#FFFFFF",
                          strokeWidth: 2,
                        }}
                        activeDot={{
                          r: 5.5,
                          fill: "#2F5B4F",
                          stroke: "#FFFFFF",
                          strokeWidth: 2.5,
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmptyState
                    title="还没有可复盘的发布"
                    hint="把内容推进到「已发布」并录入流量后，这里会生成播放走势。"
                  />
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-[#F1EEE7] pt-3 text-[11.5px] text-[#989286]">
                <span>
                  {latestTrend
                    ? `最新发布日 ${latestTrend.date.replace(/-/g, ".")} · ${latestTrend.count} 篇 · ${formatNumber(latestTrend.views)} 次播放`
                    : "暂无发布记录"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-3 rounded-full bg-[#2F5B4F]" />
                  每个点为一个发布日的播放量合计
                </span>
              </div>
            </div>

            {/* 平台对比 */}
            <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    平台表现对比
                  </h3>
                  <p className="mt-1 text-[12px] text-muted">
                    各平台内容产出数量与平均播放量
                  </p>
                </div>
                <div className="hidden shrink-0 items-center gap-3 pt-0.5 text-[10.5px] text-muted sm:flex">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-3 rounded-sm bg-[#DED8CC]" />
                    数量
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-3 rounded-sm bg-[#2F5B4F]" />
                    平均播放
                  </span>
                </div>
              </div>

              <div className="mt-4 h-[288px] w-full">
                {data.items.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={data.platformStats}
                      margin={{ top: 8, right: -8, left: -16, bottom: 0 }}
                      barGap={4}
                    >
                      <CartesianGrid
                        vertical={false}
                        stroke="#EEEAE2"
                        strokeDasharray="3 6"
                      />
                      <XAxis
                        dataKey="shortLabel"
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                        tick={{ fill: "#7F796F", fontSize: 11.5 }}
                        dy={8}
                      />
                      <YAxis
                        yAxisId="views"
                        axisLine={false}
                        tickLine={false}
                        width={48}
                        tick={{ fill: "#8B857A", fontSize: 11 }}
                        tickFormatter={(value) => formatAxisNumber(Number(value))}
                      />
                      <YAxis
                        yAxisId="count"
                        orientation="right"
                        axisLine={false}
                        tickLine={false}
                        width={28}
                        allowDecimals={false}
                        tick={{ fill: "#A8A296", fontSize: 11 }}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(35, 34, 30, 0.035)" }}
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={TOOLTIP_LABEL_STYLE}
                        itemStyle={{ padding: 0 }}
                        labelFormatter={(label) => String(label)}
                        formatter={(value, name) => {
                          if (name === "avgViews") {
                            return [
                              `${formatNumber(Number(value))} 次`,
                              "平均播放",
                            ];
                          }
                          return [`${formatNumber(Number(value))} 篇`, "内容数量"];
                        }}
                      />
                      <Bar
                        yAxisId="count"
                        dataKey="count"
                        name="count"
                        fill="#DED8CC"
                        barSize={15}
                        radius={[5, 5, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        yAxisId="views"
                        dataKey="avgViews"
                        name="avgViews"
                        barSize={15}
                        radius={[5, 5, 0, 0]}
                        isAnimationActive={false}
                      >
                        {data.platformStats.map((stat) => (
                          <Cell
                            key={stat.platform}
                            fill={PLATFORM_META[stat.platform].color}
                          />
                        ))}
                      </Bar>
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmptyState
                    title="暂无平台数据"
                    hint="发布内容并录入流量后，这里会对比各平台的产出与平均播放。"
                  />
                )}
              </div>

              <p className="mt-2 border-t border-[#F1EEE7] pt-3 text-[11.5px] leading-relaxed text-[#989286]">
                左轴为平均播放量（平台色柱），右轴为内容数量（浅色柱）；暂无已发布内容的平台计为 0。
              </p>
            </div>
          </section>

          {/* 数据录入表 */}
          <section className="mt-4 overflow-hidden rounded-2xl border border-line bg-white shadow-card">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    已发布内容数据录入
                  </h3>
                  {dirtyCount > 0 ? (
                    <span className="rounded-full bg-[#FBF1E3] px-2 py-0.5 text-[10.5px] font-medium text-[#9A6A22]">
                      {dirtyCount} 项待保存
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[12px] text-muted">
                  修改播放、点赞、评论、收藏后保存，上方 KPI 与图表会立即刷新。
                </p>
              </div>
              {dirtyCount > 1 ? (
                <button
                  type="button"
                  onClick={() => void persistRows(dirtyIds)}
                  disabled={busy || refreshing}
                  className="btn-primary h-9 px-3.5 text-[12.5px]"
                >
                  {savingAll ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  保存全部（{dirtyCount}）
                </button>
              ) : null}
            </div>

            {data.items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#F3F0EA] text-[#9B958A]">
                  <Send size={19} />
                </span>
                <p className="mt-3 text-[14px] font-medium text-ink">
                  还没有已发布内容
                </p>
                <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted">
                  在「选题看板」把内容拖到「已发布」，或在「发布日历」新建一条已发布内容，就可以在这里录入流量数据。
                </p>
              </div>
            ) : (
              <>
                <div className="nice-scroll overflow-x-auto">
                  <table className="w-full min-w-[960px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-line bg-[#FBFAF7] text-[11.5px] font-medium text-[#888277]">
                        <th className="px-5 py-3 font-medium">内容</th>
                        <th className="px-3 py-3 font-medium">平台</th>
                        <th className="whitespace-nowrap px-3 py-3 font-medium">
                          发布日期
                        </th>
                        {METRIC_FIELDS.map((field) => (
                          <th
                            key={field.key}
                            className="whitespace-nowrap px-3 py-3 text-right font-medium"
                          >
                            {field.key === "views" ? "播放 / 阅读" : field.label.replace("数", "")}
                          </th>
                        ))}
                        <th className="px-5 py-3 text-right font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((item) => {
                        const draft = drafts[item.id] ?? draftFromItem(item);
                        const dirty = isDraftDirty(drafts[item.id], item);
                        const savingRow = savingIds.includes(item.id);

                        return (
                          <tr
                            key={item.id}
                            className={`border-t border-[#F1EEE7] align-middle transition-colors duration-150 ${
                              dirty ? "bg-[#FFFBF4]" : "hover:bg-[#FCFBF8]"
                            }`}
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-start gap-2">
                                <div className="min-w-0">
                                  <p
                                    title={item.title}
                                    className="line-clamp-2 max-w-[300px] text-[13px] font-medium leading-[1.55] text-ink"
                                  >
                                    {item.title}
                                  </p>
                                  <p className="mt-1 line-clamp-1 max-w-[300px] text-[11px] text-[#9C968B]">
                                    {item.tags.length > 0
                                      ? item.tags.map((tag) => `#${tag}`).join("  ")
                                      : "暂无标签"}
                                  </p>
                                </div>
                                {!item.has_metrics ? (
                                  <span className="mt-0.5 shrink-0 rounded-md bg-[#FBF1E3] px-1.5 py-0.5 text-[10px] font-medium text-[#9A6A22]">
                                    待录入
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-3 py-3.5">
                              <PlatformBadge platform={item.platform} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 text-[12.5px] tabular-nums text-[#625D54]">
                              {formatDotDate(item.publish_date)}
                            </td>
                            {METRIC_FIELDS.map((field) => {
                              const changed =
                                parseDraftNumber(draft[field.key]) !==
                                item.metrics[field.key];
                              return (
                                <td key={field.key} className="px-3 py-3.5 text-right">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    inputMode="numeric"
                                    aria-label={`${item.title} 的${field.label}`}
                                    value={draft[field.key]}
                                    disabled={savingRow}
                                    onChange={(event) =>
                                      updateDraft(item, field.key, event.target.value)
                                    }
                                    onBlur={() => handleMetricBlur(item)}
                                    onKeyDown={(event) => {
                                      if (event.key !== "Enter") {
                                        return;
                                      }
                                      event.preventDefault();
                                      if (isDraftDirty(drafts[item.id], item)) {
                                        void persistRows([item.id]);
                                      }
                                    }}
                                    className={`h-9 w-[104px] rounded-lg border px-2.5 text-right text-[13px] font-medium tabular-nums text-ink outline-none transition focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent/10 disabled:cursor-wait disabled:opacity-60 ${
                                      changed
                                        ? "border-[#E2C59F] bg-[#FFFDF9]"
                                        : "border-[#E8E3DA] bg-white hover:border-[#D3CCBE]"
                                    }`}
                                  />
                                </td>
                              );
                            })}
                            <td className="px-5 py-3.5 text-right">
                              {savingRow ? (
                                <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#EEF4F1] px-2.5 text-[12px] font-medium text-accent">
                                  <Loader2 size={13} className="animate-spin" />
                                  保存中
                                </span>
                              ) : dirty ? (
                                <button
                                  type="button"
                                  onClick={() => void persistRows([item.id])}
                                  disabled={busy || refreshing}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[12px] font-medium text-[#F9F7F1] shadow-sm transition hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                                >
                                  <Check size={13} />
                                  保存
                                </button>
                              ) : (
                                <span className="inline-flex h-8 items-center gap-1 text-[11.5px] text-[#A29C91]">
                                  <Check size={13} className="text-[#6FA58F]" />
                                  已同步
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="border-t border-line bg-[#FBFAF7] px-5 py-3 text-[11.5px] leading-relaxed text-[#918B80]">
                  统计口径：互动数 = 点赞 + 评论 + 收藏；平均单篇播放量 = 总播放量 ÷ 已发布篇数；输入值按非负整数保存（按 Enter 可快速保存当前行）。
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
