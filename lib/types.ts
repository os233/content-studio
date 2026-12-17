export const PLATFORMS = [
  "xiaohongshu",
  "bilibili",
  "wechat",
  "douyin",
  "youtube",
] as const;

export type Platform = (typeof PLATFORMS)[number];

export const STATUSES = [
  "idea",
  "writing",
  "editing",
  "scheduled",
  "published",
] as const;

export type Status = (typeof STATUSES)[number];

/** 与 contents 表一一对应；tags 对外始终为字符串数组。 */
export interface Content {
  id: number;
  title: string;
  platform: Platform;
  status: Status;
  script_body: string;
  tags: string[];
  scheduled_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContentWriteInput {
  title: string;
  platform: Platform;
  status: Status;
  script_body: string;
  tags: string[];
  scheduled_date: string | null;
}

export type ContentPatchInput = Partial<ContentWriteInput>;

export interface Metrics {
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  updated_at: string;
}

export type MetricsInput = Omit<Metrics, "updated_at">;

export interface PublishedAnalyticsItem {
  id: number;
  title: string;
  platform: Platform;
  tags: string[];
  scheduled_date: string | null;
  /** 统计口径：优先 scheduled_date，否则取 updated_at 的本地日期。 */
  publish_date: string;
  has_metrics: boolean;
  metrics: MetricsInput & { updated_at: string | null };
}

export interface PlatformStat {
  platform: Platform;
  label: string;
  shortLabel: string;
  count: number;
  totalViews: number;
  avgViews: number;
  totalInteractions: number;
}

export interface TrendPoint {
  date: string;
  label: string;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  count: number;
  titles: string[];
}

export interface AnalyticsSummary {
  publishedCount: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  totalFavorites: number;
  totalInteractions: number;
  avgViews: number;
}

export interface AnalyticsResponse {
  summary: AnalyticsSummary;
  platformStats: PlatformStat[];
  trend: TrendPoint[];
  items: PublishedAnalyticsItem[];
  generatedAt: string;
}
