import { NextResponse } from "next/server";
import { PLATFORM_META } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { parseTags } from "@/lib/contents";
import {
  PLATFORMS,
  type AnalyticsResponse,
  type AnalyticsSummary,
  type Platform,
  type PlatformStat,
  type PublishedAnalyticsItem,
  type TrendPoint,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AnalyticsRow {
  id: number;
  title: string;
  platform: Platform;
  tags: string;
  scheduled_date: string | null;
  publish_date: string;
  metrics_id: number | null;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  metrics_updated_at: string | null;
}

/**
 * GET /api/analytics —— 聚合已发布内容的流量数据，供 KPI、图表与录入表共用。
 * 统计口径：发布日期优先取 scheduled_date，否则取 updated_at 的本地日期。
 */
export async function GET() {
  try {
    const rows = getDb()
      .prepare(
        `SELECT
           c.id,
           c.title,
           c.platform,
           c.tags,
           c.scheduled_date,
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
         ORDER BY publish_date DESC, c.id DESC`,
      )
      .all() as AnalyticsRow[];

    const items: PublishedAnalyticsItem[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      platform: row.platform,
      tags: parseTags(row.tags),
      scheduled_date: row.scheduled_date,
      publish_date: row.publish_date,
      has_metrics: row.metrics_id !== null,
      metrics: {
        views: row.views,
        likes: row.likes,
        comments: row.comments,
        favorites: row.favorites,
        updated_at: row.metrics_updated_at,
      },
    }));

    let totalViews = 0;
    let totalLikes = 0;
    let totalComments = 0;
    let totalFavorites = 0;
    for (const item of items) {
      totalViews += item.metrics.views;
      totalLikes += item.metrics.likes;
      totalComments += item.metrics.comments;
      totalFavorites += item.metrics.favorites;
    }
    const publishedCount = items.length;
    const summary: AnalyticsSummary = {
      publishedCount,
      totalViews,
      totalLikes,
      totalComments,
      totalFavorites,
      totalInteractions: totalLikes + totalComments + totalFavorites,
      avgViews: publishedCount > 0 ? Math.round(totalViews / publishedCount) : 0,
    };

    const platformStats: PlatformStat[] = PLATFORMS.map((platform) => {
      const meta = PLATFORM_META[platform];
      const list = items.filter((item) => item.platform === platform);
      const views = list.reduce((sum, item) => sum + item.metrics.views, 0);
      const interactions = list.reduce(
        (sum, item) =>
          sum + item.metrics.likes + item.metrics.comments + item.metrics.favorites,
        0,
      );
      return {
        platform,
        label: meta.label,
        shortLabel: meta.shortLabel,
        count: list.length,
        totalViews: views,
        avgViews: list.length > 0 ? Math.round(views / list.length) : 0,
        totalInteractions: interactions,
      };
    });

    const byDate = new Map<string, TrendPoint>();
    for (const item of items) {
      const point = byDate.get(item.publish_date) ?? {
        date: item.publish_date,
        label: item.publish_date.slice(5).replace("-", "/"),
        views: 0,
        likes: 0,
        comments: 0,
        favorites: 0,
        count: 0,
        titles: [],
      };
      point.views += item.metrics.views;
      point.likes += item.metrics.likes;
      point.comments += item.metrics.comments;
      point.favorites += item.metrics.favorites;
      point.count += 1;
      point.titles.push(item.title);
      byDate.set(item.publish_date, point);
    }
    const trend = Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    const payload: AnalyticsResponse = {
      summary,
      platformStats,
      trend,
      items,
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
