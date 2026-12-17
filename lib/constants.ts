import type { Platform, Status } from "./types";
import { PLATFORMS, STATUSES } from "./types";

export { PLATFORMS, STATUSES } from "./types";

export interface PlatformMeta {
  label: string;
  shortLabel: string;
  /** 图表与色点主色 */
  color: string;
  /** 徽章浅底 */
  soft: string;
  /** 徽章描边 */
  border: string;
  /** 徽章文字 */
  text: string;
}

export const PLATFORM_META: Record<Platform, PlatformMeta> = {
  xiaohongshu: {
    label: "小红书",
    shortLabel: "小红书",
    color: "#E04A78",
    soft: "#FCECF2",
    border: "#F5C8D8",
    text: "#9E2C52",
  },
  bilibili: {
    label: "B站",
    shortLabel: "B站",
    color: "#1C9AB8",
    soft: "#E8F6FA",
    border: "#C2E5EE",
    text: "#176E83",
  },
  wechat: {
    label: "公众号",
    shortLabel: "公众号",
    color: "#2F9E6E",
    soft: "#E9F7F0",
    border: "#C1E7D4",
    text: "#1F6F4D",
  },
  douyin: {
    label: "抖音",
    shortLabel: "抖音",
    color: "#343946",
    soft: "#EEF0F4",
    border: "#D5D9E1",
    text: "#2F3440",
  },
  youtube: {
    label: "YouTube",
    shortLabel: "YouTube",
    color: "#D7482F",
    soft: "#FCEEE9",
    border: "#F4CABE",
    text: "#9F3321",
  },
};

export const PLATFORM_ORDER: readonly Platform[] = PLATFORMS;

export interface StatusMeta {
  label: string;
  hint: string;
  color: string;
  soft: string;
  text: string;
  emptyHint: string;
}

export const STATUS_ORDER: readonly Status[] = STATUSES;

export const STATUS_META: Record<Status, StatusMeta> = {
  idea: {
    label: "灵感池",
    hint: "先记下来",
    color: "#D29A2F",
    soft: "#FBF4E4",
    text: "#8A6418",
    emptyHint: "灵感还空着，先记下一个想法吧。",
  },
  writing: {
    label: "撰写中",
    hint: "打磨脚本",
    color: "#4F7CD1",
    soft: "#EDF2FD",
    text: "#335CA8",
    emptyHint: "把灵感拖到这里，开始写脚本。",
  },
  editing: {
    label: "剪辑制作",
    hint: "拍摄与后期",
    color: "#8B6AD6",
    soft: "#F2EEFC",
    text: "#5F43A8",
    emptyHint: "拍摄或剪辑中的内容放这里。",
  },
  scheduled: {
    label: "待发布",
    hint: "排期已定",
    color: "#DE7A3E",
    soft: "#FDF0E7",
    text: "#A45420",
    emptyHint: "定好发布日期的内容拖到这里。",
  },
  published: {
    label: "已发布",
    hint: "复盘数据",
    color: "#2F9E6E",
    soft: "#E9F7F0",
    text: "#1F6F4D",
    emptyHint: "发布后拖到这里，去流量复盘录入数据。",
  },
};
