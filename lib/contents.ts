import type { Content } from "./types";

/** SQLite 返回的原始行；tags 仍是 JSON 文本。 */
export interface ContentRow {
  id: number;
  title: string;
  platform: string;
  status: string;
  script_body: string;
  tags: string;
  scheduled_date: string | null;
  created_at: string;
  updated_at: string;
}

export function parseTags(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) {
      return [];
    }
    return value.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

/** 将数据库行转换为 API / 前端使用的结构，避免把非法枚举值带出数据层。 */
export function rowToContent(row: ContentRow): Content {
  return {
    id: row.id,
    title: row.title,
    platform: row.platform as Content["platform"],
    status: row.status as Content["status"],
    script_body: row.script_body,
    tags: parseTags(row.tags),
    scheduled_date: row.scheduled_date,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
