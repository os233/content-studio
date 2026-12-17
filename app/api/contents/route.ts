import { NextRequest, NextResponse } from "next/server";
import { rowToContent, type ContentRow } from "@/lib/contents";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { errorResponse, readJson } from "@/lib/http";
import { isPlatform, isStatus, parseContentCreate } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/contents?platform=&status= —— 按最近更新倒序列出内容。 */
export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const clauses: string[] = [];
    const bindings: string[] = [];

    const platform = params.get("platform");
    if (platform) {
      if (!isPlatform(platform)) {
        throw new AppError("不支持的平台筛选值");
      }
      clauses.push("platform = ?");
      bindings.push(platform);
    }

    const status = params.get("status");
    if (status) {
      if (!isStatus(status)) {
        throw new AppError("不支持的状态筛选值");
      }
      clauses.push("status = ?");
      bindings.push(status);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = getDb()
      .prepare(`SELECT * FROM contents ${where} ORDER BY updated_at DESC, id DESC`)
      .all(...bindings) as ContentRow[];

    return NextResponse.json({ contents: rows.map(rowToContent) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** POST /api/contents —— 新建内容；默认状态为 idea，供「快速记灵感」直接调用。 */
export async function POST(request: NextRequest) {
  try {
    const input = parseContentCreate(await readJson(request));
    const db = getDb();
    const now = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO contents
          (title, platform, status, script_body, tags, scheduled_date, created_at, updated_at)
         VALUES
          (@title, @platform, @status, @script_body, @tags, @scheduled_date, @created_at, @updated_at)`,
      )
      .run({
        title: input.title,
        platform: input.platform,
        status: input.status,
        script_body: input.script_body,
        tags: JSON.stringify(input.tags),
        scheduled_date: input.scheduled_date,
        created_at: now,
        updated_at: now,
      });

    const row = db
      .prepare("SELECT * FROM contents WHERE id = ?")
      .get(Number(result.lastInsertRowid)) as ContentRow;

    return NextResponse.json({ content: rowToContent(row) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
