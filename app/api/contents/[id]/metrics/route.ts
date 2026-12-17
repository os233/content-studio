import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { errorResponse, readJson } from "@/lib/http";
import { parseContentId, parseMetricsInput } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface ContentStatusRow {
  id: number;
  status: string;
}

/**
 * PUT /api/contents/:id/metrics —— 幂等写入某条已发布内容的流量数据。
 * 每个 content_id 仅保留一条 metrics 记录，重复保存走 UPSERT。
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const id = parseContentId(rawId);
    const db = getDb();

    const content = db
      .prepare("SELECT id, status FROM contents WHERE id = ?")
      .get(id) as ContentStatusRow | undefined;
    if (!content) {
      throw new AppError("内容不存在或已被删除", 404);
    }
    if (content.status !== "published") {
      throw new AppError("只有已发布的内容才能录入流量数据", 409);
    }

    const metrics = parseMetricsInput(await readJson(request));
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO metrics (content_id, views, likes, comments, favorites, updated_at)
       VALUES (@content_id, @views, @likes, @comments, @favorites, @updated_at)
       ON CONFLICT(content_id) DO UPDATE SET
         views = excluded.views,
         likes = excluded.likes,
         comments = excluded.comments,
         favorites = excluded.favorites,
         updated_at = excluded.updated_at`,
    ).run({
      content_id: id,
      views: metrics.views,
      likes: metrics.likes,
      comments: metrics.comments,
      favorites: metrics.favorites,
      updated_at: now,
    });

    return NextResponse.json({
      metrics: {
        views: metrics.views,
        likes: metrics.likes,
        comments: metrics.comments,
        favorites: metrics.favorites,
        updated_at: now,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
