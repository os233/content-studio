import { AppError } from "./errors";
import {
  PLATFORMS,
  STATUSES,
  type ContentPatchInput,
  type ContentWriteInput,
  type MetricsInput,
  type Platform,
  type Status,
} from "./types";

export const MAX_TAGS = 8;
export const MAX_TAG_LENGTH = 20;
export const MAX_TITLE_LENGTH = 200;
export const MAX_SCRIPT_LENGTH = 100_000;
export const MAX_METRIC_VALUE = 9_999_999_999;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

export function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && (PLATFORMS as readonly string[]).includes(value);
}

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export function parseContentId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError("内容 ID 不合法");
  }
  return id;
}

export function validateTitle(value: unknown): string {
  if (typeof value !== "string") {
    throw new AppError("标题必须是文本");
  }
  const title = value.trim();
  if (!title) {
    throw new AppError("请填写内容标题");
  }
  if (title.length > MAX_TITLE_LENGTH) {
    throw new AppError(`标题不能超过 ${MAX_TITLE_LENGTH} 个字符`);
  }
  return title;
}

export function validatePlatform(value: unknown): Platform {
  if (!isPlatform(value)) {
    throw new AppError("请选择有效的发布平台");
  }
  return value;
}

export function validateStatus(value: unknown): Status {
  if (!isStatus(value)) {
    throw new AppError("请选择有效的制作状态");
  }
  return value;
}

export function validateScript(value: unknown): string {
  if (typeof value !== "string") {
    throw new AppError("脚本内容必须是文本");
  }
  if (value.length > MAX_SCRIPT_LENGTH) {
    throw new AppError(`脚本内容不能超过 ${MAX_SCRIPT_LENGTH} 个字符`);
  }
  return value;
}

export function normalizeScheduledDate(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new AppError("排期日期格式应为 YYYY-MM-DD");
  }
  const text = value.trim();
  if (!text) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    throw new AppError("排期日期格式应为 YYYY-MM-DD");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new AppError("排期日期不是一个真实存在的日期");
  }
  return text;
}

export function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new AppError("标签必须是字符串数组");
  }
  const tags: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") {
      throw new AppError("标签必须是文本");
    }
    if (/[,，]/.test(raw)) {
      throw new AppError("每个标签只能是一个词，请拆分后再提交");
    }
    const tag = raw.trim().replace(/^#+/, "").trim();
    if (!tag) {
      continue;
    }
    if (tag.length > MAX_TAG_LENGTH) {
      throw new AppError(`单个标签不能超过 ${MAX_TAG_LENGTH} 个字符`);
    }
    if (!tags.some((item) => item.toLowerCase() === tag.toLowerCase())) {
      tags.push(tag);
    }
  }
  if (tags.length > MAX_TAGS) {
    throw new AppError(`最多添加 ${MAX_TAGS} 个标签`);
  }
  return tags;
}

export function parseContentCreate(body: unknown): ContentWriteInput {
  if (!isRecord(body)) {
    throw new AppError("请求内容格式不正确");
  }
  return {
    title: validateTitle(body.title),
    platform: validatePlatform(body.platform),
    status: hasOwn(body, "status") ? validateStatus(body.status) : "idea",
    script_body: hasOwn(body, "script_body") ? validateScript(body.script_body) : "",
    tags: hasOwn(body, "tags") ? normalizeTags(body.tags) : [],
    scheduled_date: hasOwn(body, "scheduled_date")
      ? normalizeScheduledDate(body.scheduled_date)
      : null,
  };
}

export function parseContentUpdate(body: unknown): ContentPatchInput {
  if (!isRecord(body)) {
    throw new AppError("请求内容格式不正确");
  }
  const patch: ContentPatchInput = {};
  let recognized = 0;

  if (hasOwn(body, "title")) {
    patch.title = validateTitle(body.title);
    recognized += 1;
  }
  if (hasOwn(body, "platform")) {
    patch.platform = validatePlatform(body.platform);
    recognized += 1;
  }
  if (hasOwn(body, "status")) {
    patch.status = validateStatus(body.status);
    recognized += 1;
  }
  if (hasOwn(body, "script_body")) {
    patch.script_body = validateScript(body.script_body);
    recognized += 1;
  }
  if (hasOwn(body, "tags")) {
    patch.tags = normalizeTags(body.tags);
    recognized += 1;
  }
  if (hasOwn(body, "scheduled_date")) {
    patch.scheduled_date = normalizeScheduledDate(body.scheduled_date);
    recognized += 1;
  }

  if (recognized === 0) {
    throw new AppError("没有可更新的字段");
  }
  return patch;
}

const METRIC_FIELDS: ReadonlyArray<readonly [keyof MetricsInput, string]> = [
  ["views", "播放/阅读量"],
  ["likes", "点赞数"],
  ["comments", "评论数"],
  ["favorites", "收藏数"],
];

export function parseMetricsInput(body: unknown): MetricsInput {
  if (!isRecord(body)) {
    throw new AppError("请求内容格式不正确");
  }
  const metrics = {} as MetricsInput;
  for (const [field, label] of METRIC_FIELDS) {
    const value = body[field];
    if (typeof value !== "number" || !Number.isSafeInteger(value)) {
      throw new AppError(`${label}必须是不小于 0 的整数`);
    }
    if (value < 0) {
      throw new AppError(`${label}不能为负数`);
    }
    if (value > MAX_METRIC_VALUE) {
      throw new AppError(`${label}超出可记录范围`);
    }
    metrics[field] = value;
  }
  return metrics;
}
