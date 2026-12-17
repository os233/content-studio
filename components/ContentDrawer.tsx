"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  Eye,
  Loader2,
  PenLine,
  Trash2,
  X,
} from "lucide-react";
import { STATUS_META, PLATFORM_META } from "@/lib/constants";
import { offsetDateKey } from "@/lib/date";
import { apiRequest, getErrorMessage } from "@/lib/client-api";
import { countScriptChars } from "@/lib/format";
import {
  PLATFORMS,
  STATUSES,
  type Content,
  type Platform,
  type Status,
} from "@/lib/types";
import { MarkdownPreview } from "./MarkdownPreview";
import { StatusBadge } from "./PlatformBadge";
import { useToast } from "./ToastProvider";

const MAX_TAGS = 8;
const MAX_TAG_LENGTH = 20;

export interface DrawerDefaults {
  platform?: Platform;
  status?: Status;
  scheduled_date?: string | null;
  title?: string;
}

export type DrawerState =
  | { mode: "create"; defaults?: DrawerDefaults }
  | { mode: "edit"; content: Content };

interface ContentDrawerProps {
  state: DrawerState;
  onClose: () => void;
  onSaved: (content: Content, mode: "create" | "edit") => void;
  onDeleted: (id: number) => void;
}

const QUICK_DATES: ReadonlyArray<{ label: string; offset: number }> = [
  { label: "今天", offset: 0 },
  { label: "明天", offset: 1 },
  { label: "7 天后", offset: 7 },
];

function splitTagInput(raw: string): string[] {
  return raw
    .split(/[,，]/)
    .map((part) => part.trim().replace(/^#+/, "").trim())
    .filter(Boolean);
}

/** 合并已添加标签与输入框草稿；超过数量或长度时返回明确的中文错误。 */
function mergeTags(
  base: string[],
  raw: string,
): { tags: string[]; error: string | null } {
  const next = [...base];
  for (const part of splitTagInput(raw)) {
    if (part.length > MAX_TAG_LENGTH) {
      return { tags: base, error: `单个标签不能超过 ${MAX_TAG_LENGTH} 个字符` };
    }
    if (!next.some((tag) => tag.toLowerCase() === part.toLowerCase())) {
      next.push(part);
    }
  }
  if (next.length > MAX_TAGS) {
    return { tags: base, error: `最多添加 ${MAX_TAGS} 个标签` };
  }
  return { tags: next, error: null };
}

function resolveInitialStatus(
  existing: Content | null,
  defaults?: DrawerDefaults,
): Status {
  if (existing) {
    return existing.status;
  }
  if (defaults?.status) {
    return defaults.status;
  }
  return defaults?.scheduled_date ? "scheduled" : "idea";
}

export function ContentDrawer({
  state,
  onClose,
  onSaved,
  onDeleted,
}: ContentDrawerProps) {
  const toast = useToast();
  const existing = state.mode === "edit" ? state.content : null;
  const defaults = state.mode === "create" ? state.defaults : undefined;

  const [title, setTitle] = useState(existing?.title ?? defaults?.title ?? "");
  const [platform, setPlatform] = useState<Platform>(
    existing?.platform ?? defaults?.platform ?? "xiaohongshu",
  );
  const [status, setStatus] = useState<Status>(() =>
    resolveInitialStatus(existing, defaults),
  );
  const [scheduledDate, setScheduledDate] = useState(
    existing?.scheduled_date ?? defaults?.scheduled_date ?? "",
  );
  const [tags, setTags] = useState<string[]>(existing?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);
  const [scriptBody, setScriptBody] = useState(existing?.script_body ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // 锁定页面滚动，并支持 Escape 关闭（删除确认优先关闭确认条）
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || saving) {
        return;
      }
      if (confirmDelete) {
        setConfirmDelete(false);
        return;
      }
      onCloseRef.current();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [saving, confirmDelete]);

  // 新建时自动聚焦标题；编辑时不抢焦点，避免误触覆盖
  useEffect(() => {
    if (state.mode !== "create") {
      return;
    }
    const timer = window.setTimeout(() => titleRef.current?.focus(), 140);
    return () => window.clearTimeout(timer);
  }, [state.mode]);

  function requestClose() {
    if (!saving) {
      onClose();
    }
  }

  function commitTagInput() {
    if (!tagInput.trim()) {
      setTagInput("");
      setTagError(null);
      return;
    }
    const merged = mergeTags(tags, tagInput);
    if (merged.error) {
      setTagError(merged.error);
      return;
    }
    setTags(merged.tags);
    setTagInput("");
    setTagError(null);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === "," || event.key === "，") {
      event.preventDefault();
      commitTagInput();
      return;
    }
    if (event.key === "Backspace" && tagInput === "" && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
      setTagError(null);
    }
  }

  function removeTag(tag: string) {
    setTags((prev) => prev.filter((item) => item !== tag));
    setTagError(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setFormError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError("请先填写内容标题");
      titleRef.current?.focus();
      return;
    }
    if (cleanTitle.length > 200) {
      setFormError("标题不能超过 200 个字符");
      titleRef.current?.focus();
      return;
    }

    let finalTags = tags;
    if (tagInput.trim()) {
      const merged = mergeTags(tags, tagInput);
      if (merged.error) {
        setTagError(merged.error);
        return;
      }
      finalTags = merged.tags;
      setTags(merged.tags);
      setTagInput("");
    }

    const payload = {
      title: cleanTitle,
      platform,
      status,
      script_body: scriptBody,
      tags: finalTags,
      scheduled_date: scheduledDate || null,
    };

    setSaving(true);
    try {
      if (state.mode === "create") {
        const result = await apiRequest<{ content: Content }>("/api/contents", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("内容已创建");
        onSaved(result.content, "create");
      } else {
        const result = await apiRequest<{ content: Content }>(
          `/api/contents/${state.content.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        toast.success("修改已保存");
        onSaved(result.content, "edit");
      }
      onClose();
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (saving || state.mode !== "edit") {
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await apiRequest<{ ok: boolean }>(`/api/contents/${state.content.id}`, {
        method: "DELETE",
      });
      toast.success("内容已删除");
      onDeleted(state.content.id);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  if (typeof document === "undefined") {
    return null;
  }

  // 通过 Portal 挂到 body，避免页面容器的 transform 影响 fixed 定位
  return createPortal(
    <>
      <div
        aria-hidden="true"
        onClick={requestClose}
        className="animate-backdrop-in fixed inset-0 z-40 bg-[#1F1D18]/35 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-heading"
        className="animate-drawer-in fixed inset-y-0 right-0 z-50 flex w-full max-w-[580px] flex-col bg-[#FFFEFB] shadow-[-24px_0_60px_-24px_rgba(35,34,30,0.38)]"
      >
        {/* 抽屉头部 */}
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="page-eyebrow !tracking-[0.16em]">
                {existing ? "CONTENT DETAIL" : "NEW CONTENT"}
              </span>
              <StatusBadge status={status} />
              {existing ? (
                <span className="text-[11px] tabular-nums text-[#A39D92]">
                  #{existing.id}
                </span>
              ) : null}
            </div>
            <h2
              id="drawer-heading"
              className="mt-1.5 truncate text-[19px] font-semibold tracking-[-0.02em] text-ink"
            >
              {existing ? "编辑内容" : "新建内容"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="关闭编辑抽屉"
            onClick={requestClose}
            disabled={saving}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-white text-muted transition hover:border-[#D5CEC1] hover:text-ink disabled:opacity-40"
          >
            <X size={17} />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="nice-scroll flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {formError ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-[#F2C9C1] bg-[#FDF2F0] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#8F3A2D]"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}

            {/* 标题 */}
            <div>
              <label htmlFor="content-title" className="field-label">
                标题
              </label>
              <input
                ref={titleRef}
                id="content-title"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                placeholder="给这篇内容起一个清楚的标题…"
                autoComplete="off"
                className="w-full rounded-xl border border-transparent bg-[#F8F6F1] px-3.5 py-3 text-[17px] font-semibold leading-snug tracking-[-0.015em] text-ink outline-none transition placeholder:font-normal placeholder:text-[#A9A397] hover:border-[#E1DBCF] focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent/10 sm:text-[18px]"
              />
              <div className="mt-1.5 text-right text-[11px] tabular-nums text-[#A7A195]">
                {title.trim().length} / 200
              </div>
            </div>

            {/* 发布平台 */}
            <div className="mt-3">
              <span className="field-label">发布平台</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="发布平台">
                {PLATFORMS.map((item) => {
                  const meta = PLATFORM_META[item];
                  const active = platform === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPlatform(item)}
                      className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-[12.5px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 ${
                        active
                          ? "shadow-[0_1px_2px_rgba(35,34,30,0.06)]"
                          : "border-[#E8E3DA] bg-white text-[#77726A] hover:border-[#D6CFC2] hover:text-ink"
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: meta.soft,
                              borderColor: meta.border,
                              color: meta.text,
                            }
                          : undefined
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 状态与排期 */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="content-status" className="field-label">
                  制作状态
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full"
                    style={{ backgroundColor: STATUS_META[status].color }}
                  />
                  <select
                    id="content-status"
                    value={status}
                    onChange={(event) => setStatus(event.target.value as Status)}
                    className="field-input cursor-pointer appearance-none pl-7 pr-9 font-medium"
                  >
                    {STATUSES.map((item) => (
                      <option key={item} value={item}>
                        {STATUS_META[item].label} · {STATUS_META[item].hint}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#969085]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="content-date" className="field-label">
                  排期 / 发布日期
                </label>
                <div className="relative">
                  <CalendarDays
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-[#9B958A]"
                  />
                  <input
                    id="content-date"
                    type="date"
                    value={scheduledDate}
                    onChange={(event) => setScheduledDate(event.target.value)}
                    className="field-input relative pl-9 tabular-nums"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {QUICK_DATES.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setScheduledDate(offsetDateKey(item.offset))}
                      className="rounded-lg border border-[#E8E3DA] bg-[#FBFAF7] px-2 py-1 text-[11px] font-medium text-[#716C62] transition hover:border-[#D2CBBD] hover:bg-white hover:text-ink"
                    >
                      {item.label}
                    </button>
                  ))}
                  {scheduledDate ? (
                    <button
                      type="button"
                      onClick={() => setScheduledDate("")}
                      className="rounded-lg px-2 py-1 text-[11px] font-medium text-[#9B958A] transition hover:bg-[#F5F2EC] hover:text-ink"
                    >
                      清除
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-[#9B958A]">
              排期日期会同步到发布日历，并作为已发布内容的发布日期；未设置时按最后更新时间统计。
            </p>

            {/* 标签 */}
            <div className="mt-5">
              <label htmlFor="content-tags" className="field-label">
                标签
                <span className="ml-1.5 font-normal text-[#A7A195]">
                  最多 {MAX_TAGS} 个，回车或逗号添加
                </span>
              </label>
              <div className="flex min-h-[44px] flex-wrap items-center gap-1.5 rounded-xl border border-line bg-white px-2.5 py-1.5 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/10">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F2EFE8] py-1 pl-2 pr-1 text-[12px] font-medium text-[#5F5A50]"
                  >
                    #{tag}
                    <button
                      type="button"
                      aria-label={`移除标签 ${tag}`}
                      onClick={() => removeTag(tag)}
                      className="grid h-4 w-4 place-items-center rounded-md text-[#989286] transition hover:bg-white hover:text-ink"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
                <input
                  id="content-tags"
                  type="text"
                  value={tagInput}
                  onChange={(event) => {
                    setTagInput(event.target.value);
                    if (tagError) {
                      setTagError(null);
                    }
                  }}
                  onKeyDown={handleTagKeyDown}
                  onBlur={commitTagInput}
                  maxLength={80}
                  autoComplete="off"
                  placeholder={
                    tags.length === 0 ? "例如：运营干货，回车添加" : "继续添加…"
                  }
                  className="h-7 min-w-[120px] flex-1 bg-transparent px-1 text-[13px] text-ink outline-none placeholder:text-[#ABA59A]"
                />
              </div>
              {tagError ? (
                <p className="mt-1.5 text-[11.5px] text-[#C0453A]">{tagError}</p>
              ) : null}
            </div>

            {/* 脚本 */}
            <div className="mt-5">
              <div className="mb-2 flex items-end justify-between gap-3">
                <label htmlFor="content-script" className="field-label !mb-0">
                  脚本 / 提纲
                </label>
                <div
                  className="flex items-center gap-0.5 rounded-lg bg-[#F2EFE8] p-0.5"
                  role="tablist"
                  aria-label="脚本编辑模式"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "write"}
                    onClick={() => setTab("write")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition ${
                      tab === "write"
                        ? "bg-white text-ink shadow-sm"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <PenLine size={13} />
                    编辑
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "preview"}
                    onClick={() => setTab("preview")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition ${
                      tab === "preview"
                        ? "bg-white text-ink shadow-sm"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <Eye size={13} />
                    预览
                  </button>
                </div>
              </div>

              {tab === "write" ? (
                <textarea
                  id="content-script"
                  value={scriptBody}
                  onChange={(event) => setScriptBody(event.target.value)}
                  spellCheck={false}
                  placeholder={
                    "# 标题\n\n## 开头钩子\n- 用一句话写下观众为什么要看下去\n\n## 正文要点\n1. \n2. \n\n## 互动引导\n"
                  }
                  className="nice-scroll min-h-[290px] w-full resize-y rounded-2xl border border-line bg-[#FCFBF8] px-4 py-3.5 text-[13.5px] leading-[1.8] text-[#34312C] outline-none transition placeholder:text-[#B3ADA2] focus:border-accent focus:bg-white focus:ring-2 focus:ring-accent/10"
                />
              ) : (
                <div className="nice-scroll min-h-[290px] max-h-[430px] overflow-y-auto rounded-2xl border border-line bg-[#FFFEFB] px-5 py-4">
                  <MarkdownPreview source={scriptBody} />
                </div>
              )}

              <div className="mt-2 flex items-center justify-between gap-3 text-[11.5px] text-[#9C968B]">
                <span>支持 Markdown：# 标题、**加粗**、- 列表、&gt; 引用</span>
                <span className="shrink-0 tabular-nums">
                  {countScriptChars(scriptBody)} 字
                </span>
              </div>
            </div>
          </div>

          {/* 删除确认条 */}
          {existing && confirmDelete ? (
            <div className="mx-5 mb-3 flex flex-col gap-2 rounded-xl border border-[#F2C9C1] bg-[#FDF2F0] px-3.5 py-3 sm:mx-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] leading-relaxed text-[#8F3A2D]">
                删除后，这篇内容及其流量数据都会永久移除，无法恢复。
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={saving}
                  className="h-8 rounded-lg border border-[#E9CFC9] bg-white px-3 text-[12px] font-medium text-[#6E504A] transition hover:bg-[#FBF7F5] disabled:opacity-50"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#B84535] px-3 text-[12px] font-medium text-white transition hover:bg-[#A03A2B] disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                  确认删除
                </button>
              </div>
            </div>
          ) : null}

          {/* 底部操作栏 */}
          <div className="flex items-center justify-between gap-3 border-t border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
            {existing ? (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setConfirmDelete(true);
                }}
                disabled={saving || confirmDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[#A24A3D] transition hover:bg-[#FBEFEC] disabled:opacity-40"
              >
                <Trash2 size={14} />
                删除
              </button>
            ) : (
              <span className="hidden text-[11.5px] text-[#9C968B] sm:inline">
                创建后可随时修改
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="btn-secondary h-10 px-4"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-primary h-10 min-w-[104px] px-5"
              >
                {saving ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Check size={15} />
                )}
                {saving ? "保存中…" : existing ? "保存修改" : "创建内容"}
              </button>
            </div>
          </div>
        </form>
      </aside>
    </>,
    document.body,
  );
}
