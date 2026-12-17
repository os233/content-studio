import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Content Studio · 内容创作与排期",
    template: "%s · Content Studio",
  },
  description:
    "面向自媒体与内容运营的极简工作台：收集选题灵感、推进制作流程、安排发布日历、复盘流量数据。",
};

export const viewport: Viewport = {
  themeColor: "#F5F3EE",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
