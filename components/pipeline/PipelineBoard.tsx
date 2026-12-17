"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from "@hello-pangea/dnd";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  FileText,
  GripVertical,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { ContentDrawer, type DrawerState } from "@/components/ContentDrawer";
import { PlatformBadge, PlatformDot } from "@/components/PlatformBadge";
import { useToast } from "@/components/ToastProvider";
import { apiRequest, getErrorMessage } from "@/lib/client-api";
import { PLATFORM_META, PLATFORMS, STATUS_META, STATUS_ORDER } from "@/lib/constants";
import { formatCardDate } from "@/lib/date";
import { countScriptChars } from "@/lib/format";
import type { Content, Platform, Status } from "@/lib/types";

type PlatformFilter = "all" | Platform;

function FilterChip({
  active,
  onClick,
  count,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count: number | null;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 ${
        active
          ? "border-ink bg-ink text-[#F8F5EE] shadow-sm"
          : "border-[#E4DFD5] bg-white/70 text-[#716C62] hover:border-[#CFC8BA] hover:bg-white hover:text-ink"
      }`}
    >
      {children}
      <span
        className={`ml-0.5 rounded-full px-1.5 py-px text-[10.5px] tabular-nums ${
          active ? "bg-white/15 text-[#F0EBE1]" : "bg-[#F1EEE7] text-[#8E887D]"
        }`}
      >
        {count === null ? "—" : count}
      </span>
    </button>
  );
}

export function PipelineBoard() {
  const toast = useToast();
  const [contents, setContents] = useState<Content[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PlatformFilter>("all");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPlatform, setQuickPlatform] = useState<Platform>("xiaohongshu");
  const [adding, setAdding] = useState(false);
  const [movingId, setMovingId] = useState<number | null>(null);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);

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
    void loadContents();
  }, [loadContents]);

  function handleFilterChange(next: PlatformFilter) {
    setFilter(next);
    if (next !== "all") {
      setQuickPlatform(next);
    }
  }

  async function handleQuickAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) {
      quickInputRef.current?.focus();
      return;
    }
    if (title.length > 200) {
      toast.error("标题不能超过 200 个字符");
      return;
    }

    setAdding(true);
    try {
      const data = await apiRequest<{ content: Content }>("/api/contents", {
        method: "POST",
        body: JSON.stringify({ title, platform: quickPlatform, status: "idea" }),
      });
      setContents((prev) => (prev ? [data.content, ...prev] : [data.content]));
      setQuickTitle("");
      if (filter !== "all" && filter !== quickPlatform) {
        setFilter("all");
      }
      toast.success(`已收进灵感池 · ${PLATFORM_META[quickPlatform].label}`);
      quickInputRef.current?.focus();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setAdding(false);
    }
  }

  async function handleDragEnd(result: DropResult) {
    const { destination, source, draggableId } = result;
    if (!destination || destination.droppableId === source.droppableId) {
      return;
    }

    const nextStatus = destination.droppableId as Status;
    if (!STATUS_ORDER.includes(nextStatus)) {
      return;
    }

    const id = Number(draggableId);
    const snapshot = contents;
    const target = contents?.find((item) => item.id === id);
    if (!target || target.status === nextStatus) {
      return;
    }

    // 先做乐观更新，失败时回滚到拖拽前的完整快照
    const optimistic: Content = {
      ...target,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    };
    setContents((prev) =>
      prev ? [optimistic, ...prev.filter((item) => item.id !== id)] : prev,
    );
    setMovingId(id);

    try {
      const data = await apiRequest<{ content: Content }>(`/api/contents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setContents((prev) =>
        prev
          ? prev.map((item) => (item.id === id ? data.content : item))
          : prev,
      );
      const shortTitle =
        target.title.length > 14 ? `${target.title.slice(0, 14)}…` : target.title;
      toast.success(`「${shortTitle}」已移至「${STATUS_META[nextStatus].label}」`);
    } catch (error) {
      setContents(snapshot);
      toast.error(getErrorMessage(error));
    } finally {
      setMovingId(null);
    }
  }

  function openCreateForStatus(status: Status) {
    setDrawer({
      mode: "create",
      defaults: {
        status,
        platform: filter === "all" ? quickPlatform : filter,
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
    if (mode === "create" && filter !== "all" && content.platform !== filter) {
      setFilter("all");
    }
  }

  function handleDeleted(id: number) {
    setContents((prev) => (prev ? prev.filter((item) => item.id !== id) : prev));
  }

  const filteredContents = (contents ?? []).filter(
    (item) => filter === "all" || item.platform === filter,
  );
  const isLoading = contents === null && !loadError;

  return (
    <div className="animate-fade-up">
      {/* 页头 */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-eyebrow">PIPELINE</p>
          <h1 className="page-title">选题与制作</h1>
          <p className="page-subtitle">
            把零散的灵感，一步步推进成真正发布的内容。
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1.5 text-[12px] text-muted md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            共 {contents ? contents.length : "—"} 篇内容
          </span>
          <button
            type="button"
            onClick={() =>
              setDrawer({
                mode: "create",
                defaults: {
                  status: "idea",
                  platform: filter === "all" ? quickPlatform : filter,
                },
              })
            }
            className="btn-secondary h-10"
          >
            <Plus size={16} />
            新建内容
          </button>
        </div>
      </header>

      {/* 快速记灵感 */}
      <form
        onSubmit={handleQuickAdd}
        className="mt-6 flex flex-col gap-2 rounded-2xl border border-line bg-white p-2.5 shadow-card transition-colors focus-within:border-[#CEC7B9] sm:flex-row sm:items-center"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="ml-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F6EFE0] text-[#A5731F]">
            <Lightbulb size={17} />
          </span>
          <input
            ref={quickInputRef}
            type="text"
            value={quickTitle}
            onChange={(event) => setQuickTitle(event.target.value)}
            maxLength={200}
            disabled={contents === null}
            placeholder="记下一个选题灵感，按 Enter 收进灵感池…"
            aria-label="快速记录选题灵感"
            autoComplete="off"
            className="h-10 min-w-0 flex-1 bg-transparent px-1 text-[14.5px] text-ink outline-none placeholder:text-[#A8A296] disabled:cursor-not-allowed"
          />
        </div>
        <div className="flex items-center gap-2 sm:shrink-0">
          <div className="relative flex-1 sm:flex-none">
            <PlatformDot
              platform={quickPlatform}
              className="pointer-events-none absolute left-3 top-1/2 z-10 h-2 w-2 -translate-y-1/2"
            />
            <select
              aria-label="灵感所属平台"
              value={quickPlatform}
              onChange={(event) => setQuickPlatform(event.target.value as Platform)}
              disabled={contents === null}
              className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-line bg-[#FBFAF7] pl-7 pr-8 text-[12.5px] font-medium text-ink outline-none transition hover:border-[#D6CFC2] focus:border-accent focus:ring-2 focus:ring-accent/10 disabled:cursor-not-allowed sm:w-[118px]"
            >
              {PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {PLATFORM_META[item].label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#969085]"
            />
          </div>
          <button
            type="submit"
            disabled={adding || !quickTitle.trim() || contents === null}
            className="btn-primary h-10 shrink-0 px-4"
          >
            {adding ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Plus size={15} />
            )}
            <span>{adding ? "记录中…" : "收入灵感池"}</span>
          </button>
        </div>
      </form>

      {/* 平台筛选 */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 hidden text-[11.5px] font-medium text-[#9A9488] sm:inline">
          平台筛选
        </span>
        <FilterChip
          active={filter === "all"}
          onClick={() => handleFilterChange("all")}
          count={contents ? contents.length : null}
        >
          全部
        </FilterChip>
        {PLATFORMS.map((item) => (
          <FilterChip
            key={item}
            active={filter === item}
            onClick={() => handleFilterChange(item)}
            count={
              contents
                ? contents.filter((content) => content.platform === item).length
                : null
            }
          >
            <PlatformDot platform={item} />
            {PLATFORM_META[item].label}
          </FilterChip>
        ))}
        <span className="ml-auto hidden items-center gap-1.5 text-[11.5px] text-[#9A9488] xl:inline-flex">
          <GripVertical size={13} />
          按住卡片拖到另一列，即可推进状态
        </span>
      </div>

      {/* 看板主体 */}
      {loadError ? (
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-line bg-white px-6 py-16 text-center shadow-card">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#FBEFEC] text-[#B84A3A]">
            <AlertCircle size={20} />
          </span>
          <h2 className="mt-3.5 text-[15px] font-semibold text-ink">内容加载失败</h2>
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
      ) : isLoading ? (
        <div className="nice-scroll mt-5 overflow-x-auto pb-2">
          <div className="grid min-w-[1080px] grid-cols-5 gap-3.5">
            {STATUS_ORDER.map((status) => (
              <div
                key={status}
                className="min-h-[548px] rounded-2xl border border-[#E8E3DA] bg-[#F0EEE8]/80 p-2.5"
              >
                <div className="flex items-center gap-2 px-1.5 pb-3 pt-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: STATUS_META[status].color }}
                  />
                  <span className="text-[13px] font-semibold text-ink">
                    {STATUS_META[status].label}
                  </span>
                  <span className="skeleton ml-auto h-4 w-6" />
                </div>
                <div className="space-y-2.5">
                  {Array.from({
                    length: status === "published" ? 3 : status === "scheduled" ? 0 : 1,
                  }).map((_, index) => (
                    <div
                      key={index}
                      className="rounded-[14px] border border-[#ECE8DF] bg-white p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="skeleton h-5 w-16 rounded-full" />
                        <div className="skeleton h-3 w-12" />
                      </div>
                      <div className="skeleton mt-3.5 h-4 w-full" />
                      <div className="skeleton mt-2 h-4 w-2/3" />
                      <div className="mt-4 flex gap-1.5">
                        <div className="skeleton h-4 w-12" />
                        <div className="skeleton h-4 w-10" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <DragDropContext
          onDragEnd={(result) => {
            void handleDragEnd(result);
          }}
        >
          <div className="nice-scroll mt-5 overflow-x-auto px-0.5 pb-2">
            <div className="grid min-w-[1080px] grid-cols-5 items-stretch gap-3.5">
              {STATUS_ORDER.map((status) => {
                const meta = STATUS_META[status];
                const items = filteredContents.filter((item) => item.status === status);

                return (
                  <section
                    key={status}
                    aria-label={`${meta.label}列，共 ${items.length} 项`}
                    className="flex min-h-[552px] flex-col rounded-2xl border border-[#E7E2D9] bg-[#F0EEE8]/85 p-2.5"
                  >
                    <div className="flex items-center justify-between px-1.5 pb-2.5 pt-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        <h2 className="truncate text-[13px] font-semibold tracking-[0.01em] text-ink">
                          {meta.label}
                        </h2>
                        <span className="rounded-md border border-[#E4DFD5] bg-white/80 px-1.5 py-px text-[10.5px] font-medium tabular-nums text-[#807A70]">
                          {items.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`在「${meta.label}」新建内容`}
                        title={`在「${meta.label}」新建内容`}
                        onClick={() => openCreateForStatus(status)}
                        className="grid h-6 w-6 place-items-center rounded-lg text-[#969085] transition hover:bg-white hover:text-ink hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                      >
                        <Plus size={15} />
                      </button>
                    </div>

                    <Droppable droppableId={status}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={`flex flex-1 flex-col gap-2.5 rounded-xl p-1 transition-colors duration-150 ${
                            snapshot.isDraggingOver ? "bg-[#E5E0D4]" : ""
                          }`}
                        >
                          {items.map((item, index) => {
                            const scriptChars = countScriptChars(item.script_body);
                            return (
                              <Draggable
                                key={item.id}
                                draggableId={String(item.id)}
                                index={index}
                                isDragDisabled={movingId !== null}
                              >
                                {(dragProvided, dragSnapshot) => (
                                  <article
                                    ref={dragProvided.innerRef}
                                    {...dragProvided.draggableProps}
                                    {...dragProvided.dragHandleProps}
                                    onClick={() => setDrawer({ mode: "edit", content: item })}
                                    onKeyDown={(event) => {
                                      if (
                                        event.key === "Enter" &&
                                        !dragSnapshot.isDragging
                                      ) {
                                        event.preventDefault();
                                        setDrawer({ mode: "edit", content: item });
                                      }
                                    }}
                                    className={`group relative cursor-grab rounded-[14px] border bg-white p-3.5 transition-[box-shadow,border-color,opacity] duration-150 active:cursor-grabbing ${
                                      dragSnapshot.isDragging
                                        ? "border-[#C3BBAA] shadow-[0_18px_40px_-12px_rgba(35,34,30,0.28)]"
                                        : "border-[#E7E2D9] shadow-[0_1px_2px_rgba(35,34,30,0.04)] hover:border-[#D1CABA] hover:shadow-[0_8px_22px_-10px_rgba(35,34,30,0.16)]"
                                    } ${movingId === item.id ? "opacity-55" : ""}`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <PlatformBadge platform={item.platform} />
                                      {item.scheduled_date ? (
                                        <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] tabular-nums text-[#948E83]">
                                          <CalendarDays size={11} />
                                          {formatCardDate(item.scheduled_date)}
                                        </span>
                                      ) : item.status === "scheduled" ? (
                                        <span className="shrink-0 rounded-md bg-[#FDF0E7] px-1.5 py-0.5 text-[10px] font-medium text-[#A45420]">
                                          待排期
                                        </span>
                                      ) : null}
                                    </div>

                                    <h3 className="mt-2.5 line-clamp-3 text-[13.5px] font-semibold leading-[1.58] tracking-[-0.005em] text-ink">
                                      {item.title}
                                    </h3>

                                    {item.tags.length > 0 ? (
                                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                        {item.tags.slice(0, 2).map((tag) => (
                                          <span
                                            key={tag}
                                            className="inline-block max-w-[96px] truncate rounded-md bg-[#F6F4EF] px-1.5 py-0.5 text-[10.5px] leading-4 text-[#716C62]"
                                          >
                                            #{tag}
                                          </span>
                                        ))}
                                        {item.tags.length > 2 ? (
                                          <span className="px-0.5 text-[10.5px] text-[#9B958A]">
                                            +{item.tags.length - 2}
                                          </span>
                                        ) : null}
                                      </div>
                                    ) : null}

                                    <div className="mt-3 flex items-center justify-between border-t border-[#F2EFE9] pt-2.5 text-[10.5px] text-[#9A9488]">
                                      <span className="inline-flex min-w-0 items-center gap-1.5">
                                        <FileText size={11} className="shrink-0" />
                                        <span className="truncate">
                                          {scriptChars > 0
                                            ? `脚本 ${scriptChars} 字`
                                            : "待补充脚本"}
                                        </span>
                                      </span>
                                      <ArrowUpRight
                                        size={12}
                                        className="shrink-0 text-[#A9A295] opacity-0 transition-opacity group-hover:opacity-100"
                                      />
                                    </div>
                                  </article>
                                )}
                              </Draggable>
                            );
                          })}
                          {provided.placeholder}
                          {items.length === 0 && !snapshot.isDraggingOver ? (
                            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#D8D2C6] px-3 py-8 text-center">
                              <p className="max-w-[150px] text-[12px] leading-[1.7] text-[#948E83]">
                                {meta.emptyHint}
                              </p>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </Droppable>
                  </section>
                );
              })}
            </div>
          </div>
        </DragDropContext>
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
