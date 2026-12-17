import { PLATFORM_META, STATUS_META } from "@/lib/constants";
import type { Platform, Status } from "@/lib/types";

export function PlatformBadge({
  platform,
  size = "sm",
}: {
  platform: Platform;
  size?: "sm" | "md";
}) {
  const meta = PLATFORM_META[platform];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium leading-none ${
        size === "md" ? "px-2.5 py-1.5 text-[12px]" : "px-2 py-1 text-[11px]"
      }`}
      style={{
        backgroundColor: meta.soft,
        borderColor: meta.border,
        color: meta.text,
      }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: meta.color }}
      />
      {meta.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const meta = STATUS_META[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11.5px] font-medium leading-none"
      style={{ backgroundColor: meta.soft, color: meta.text }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: meta.color }}
      />
      {meta.label}
    </span>
  );
}

/** 浅色背景上的柔和平台色点，用于筛选器与图例。 */
export function PlatformDot({ platform, className = "h-2 w-2" }: { platform: Platform; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: PLATFORM_META[platform].color }}
    />
  );
}
