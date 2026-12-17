import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/CalendarView";

export const metadata: Metadata = {
  title: "发布日历",
};

export default function CalendarPage() {
  return <CalendarView />;
}
