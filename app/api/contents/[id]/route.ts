import { NextRequest, NextResponse } from "next/server";
import { rowToContent, type ContentRow } from "@/lib/contents";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { errorResponse, readJson } from "@/lib/http";
import { parseContentId, parseContentUpdate } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** PATCH /api/contents/:id —— 局部更新；白名单字段由 parseContentUpdate 校验。 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const id = parseContentId(rawId);
    const patch = parseContentUpdate(await readJson(request));
    const keys = Object.keys(patch) as Array<keyof typeof patch>;

    if (keys.length === 0) {
      throw new AppError("没有可更新的字段");
    }

    const assignments = keys.map((key) => `${key} = @${key}`);
    const values: Record<string, unknown> = {
      id,
      updated_at: new Date().toISOString(),
    };
    for (const key of keys) {
      const value = patch[key];
      values[key] = key === "tags" ? JSON.stringify(value) : value;
    }

    const db = getDb();
    const result = db
      .prepare(
        `UPDATE contents
         SET ${assignments.join(", ")}, updated_at = @updated_at
         WHERE id = @id`,
      )
      .run(values);

    if (result.changes === 0) {
      throw new AppError("内容不存在或已被删除", 404);
    }

    const row = db.prepare("SELECT * FROM contents WHERE id = ?").get(id) as ContentRow;
    return NextResponse.json({ content: rowToContent(row) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** DELETE /api/contents/:id —— 删除内容；metrics 通过外键级联删除。 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const id = parseContentId(rawId);
    const result = getDb().prepare("DELETE FROM contents WHERE id = ?").run(id);

    if (result.changes === 0) {
      throw new AppError("内容不存在或已被删除", 404);
    }

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return errorResponse(error);
  }
}
