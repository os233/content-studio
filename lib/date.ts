function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** 本地日历的 YYYY-MM-DD，不使用 toISOString 以避免时区偏移。 */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 用本地正午构造日期，规避夏令时切换造成的日期漂移。 */
export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function offsetDateKey(offsetDays: number, baseKey?: string): string {
  const base = baseKey ? fromDateKey(baseKey) : new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() + offsetDays);
  return toDateKey(base);
}

export interface MonthCell {
  key: string;
  day: number;
  inCurrentMonth: boolean;
}

/** 周一为一周首日，固定返回 6 行 × 7 列，保证月视图高度稳定。 */
export function buildMonthGrid(year: number, monthIndex: number): MonthCell[] {
  const first = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const mondayOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, monthIndex, 1 - mondayOffset, 12, 0, 0, 0);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return {
      key: toDateKey(date),
      day: date.getDate(),
      inCurrentMonth: date.getMonth() === monthIndex,
    };
  });
}

export function formatMonthDayCN(key: string | null): string {
  if (!key) {
    return "未排期";
  }
  const date = fromDateKey(key);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatFullDateCN(key: string | null): string {
  if (!key) {
    return "未排期";
  }
  const date = fromDateKey(key);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

/** 卡片上的简短日期：当年省略年份，跨年时补全年份。 */
export function formatCardDate(key: string | null, today = todayKey()): string {
  if (!key) {
    return "未排期";
  }
  const date = fromDateKey(key);
  const sameYear = date.getFullYear() === fromDateKey(today).getFullYear();
  const md = `${date.getMonth() + 1}月${date.getDate()}日`;
  return sameYear ? md : `${date.getFullYear()}年${md}`;
}

/** 用圆点分隔的发布日期，用于图表 tooltip 与数据表。 */
export function formatDotDate(key: string | null): string {
  if (!key) {
    return "—";
  }
  return key.replace(/-/g, ".");
}
