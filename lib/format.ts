function trimZero(value: string): string {
  return value.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

/** 千分位完整数字，用于表格、提示与精确说明。 */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat("zh-CN").format(Math.round(Number.isFinite(value) ? value : 0));
}

/** 中文紧凑数字：12.6万 / 1.2亿；用于图表坐标轴等空间有限的位置。 */
export function formatCompactNumber(value: number): string {
  const n = Number.isFinite(value) ? Math.abs(value) : 0;
  const sign = value < 0 ? "-" : "";
  if (n >= 100_000_000) {
    return `${sign}${trimZero((n / 100_000_000).toFixed(1))}亿`;
  }
  if (n >= 10_000) {
    return `${sign}${trimZero((n / 10_000).toFixed(1))}万`;
  }
  return `${sign}${formatNumber(n)}`;
}

/** 坐标轴刻度：超过 1 万用「万」，其余按千分位。 */
export function formatAxisNumber(value: number): string {
  if (value >= 10_000) {
    return formatCompactNumber(value);
  }
  return formatNumber(value);
}

/** KPI 数字：100 万以内保留完整千分位，更大时用紧凑写法。 */
export function formatKpiNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return formatCompactNumber(value);
  }
  return formatNumber(value);
}

/** 按 Unicode 字符粗略统计脚本字数（忽略首尾空白）。 */
export function countScriptChars(script: string): number {
  return Array.from(script.trim()).length;
}
