"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChartNoAxesCombined,
  LayoutGrid,
  type LucideIcon,
} from "lucide-react";
import { ToastProvider } from "./ToastProvider";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/pipeline", label: "选题看板", icon: LayoutGrid },
  { href: "/calendar", label: "发布日历", icon: CalendarDays },
  { href: "/analytics", label: "流量复盘", icon: ChartNoAxesCombined },
];

function BrandMark() {
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-ink text-[#F6F1E7] shadow-[0_2px_6px_rgba(35,34,30,0.18)]">
      <span className="font-display text-[20px] font-semibold leading-none">C</span>
      <span className="absolute right-[7px] top-[7px] h-1.5 w-1.5 rounded-full bg-[#E2A15D]" />
    </span>
  );
}

function Brand() {
  return (
    <Link href="/pipeline" className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30">
      <BrandMark />
      <span className="min-w-0">
        <span className="block font-display text-[17.5px] font-semibold leading-none tracking-[-0.015em] text-ink">
          Content Studio
        </span>
        <span className="mt-1.5 block text-[10.5px] tracking-[0.12em] text-muted">
          内容创作与排期
        </span>
      </span>
    </Link>
  );
}

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [todayLabel, setTodayLabel] = useState("");

  useEffect(() => {
    const now = new Date();
    const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    setTodayLabel(`${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`);
  }, []);

  return (
    <ToastProvider>
      <div className="min-h-screen bg-canvas text-ink">
        {/* 桌面侧边栏 */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[220px] flex-col border-r border-line bg-paper lg:flex">
          <div className="px-4 pb-2 pt-6">
            <Brand />
          </div>

          <div className="mt-7 flex-1 px-3">
            <p className="px-3 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#A29B8E]">
              工作区
            </p>
            <nav className="mt-2 space-y-1" aria-label="主导航">
              {NAV_ITEMS.map((item) => {
                const active = isActivePath(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 ${
                      active
                        ? "bg-[#ECE8DF] font-semibold text-ink"
                        : "font-medium text-[#716C62] hover:bg-[#F2EFE8] hover:text-ink"
                    }`}
                  >
                    <Icon
                      size={17}
                      strokeWidth={active ? 2.2 : 1.8}
                      className={active ? "text-accent" : "text-[#8D877C] transition-colors group-hover:text-ink"}
                    />
                    <span>{item.label}</span>
                    {active ? (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" />
                    ) : null}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-8 rounded-2xl border border-[#E9E4DA] bg-[#F8F6F1] p-3.5">
              <p className="font-display text-[12px] italic tracking-wide text-[#9A7742]">
                Create calmly.
              </p>
              <p className="mt-1.5 text-[11.5px] leading-[1.7] text-muted">
                先把灵感记下来，再决定哪一篇值得被认真做完。
              </p>
            </div>
          </div>

          <div className="px-3 pb-4">
            <div className="rounded-2xl border border-[#E7E2D8] bg-white/75 p-3.5">
              <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
                <span className="grid h-4 w-4 place-items-center rounded-full bg-[#E6F4ED]">
                  <span className="h-2 w-2 rounded-full bg-[#2F9E6E]" />
                </span>
                本地数据已连接
              </div>
              <p className="mt-1.5 text-[11.5px] leading-[1.65] text-muted">
                SQLite 实时写入，内容只保存在这台设备。
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between px-1.5 text-[11px] text-[#9A9488]">
              <span>{todayLabel || "\u00A0"}</span>
              <span className="font-display tracking-wide">v1.0</span>
            </div>
          </div>
        </aside>

        {/* 移动端顶栏 */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <Brand />
          <span className="hidden rounded-full border border-[#E1DCCF] bg-white/70 px-2.5 py-1 text-[11px] text-muted sm:inline-flex">
            {todayLabel}
          </span>
        </header>

        {/* 主内容 */}
        <main className="min-h-screen lg:pl-[220px]">
          <div className="mx-auto w-full max-w-[1500px] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
            {children}
          </div>
        </main>

        {/* 移动端底部导航 */}
        <nav
          aria-label="移动端主导航"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1.5 backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors ${
                    active ? "bg-[#ECE8DF] text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.2 : 1.8} className={active ? "text-accent" : ""} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </ToastProvider>
  );
}
