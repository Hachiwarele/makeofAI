import {
  CalendarDays, Calculator, Dice5, Globe2, House, NotebookPen, Ruler,
  Settings2, Timer, TimerReset,
} from 'lucide-react';

export const apps = {
  timer: { name: 'タイマー', english: 'Timer', keywords: '時間 カウントダウン 料理', icon: Timer, tint: 'ember' },
  calculator: { name: '電卓', english: 'Calculator', keywords: '計算 数式 関数', icon: Calculator, tint: 'silver' },
  notes: { name: 'メモ', english: 'Notes', keywords: 'ノート メモ帳 文章 チェックリスト', icon: NotebookPen, tint: 'sand' },
  world: { name: '世界時計', english: 'World Clock', keywords: '地球 時差 都市 時刻 globe', icon: Globe2, tint: 'sage' },
  calendar: { name: 'カレンダー', english: 'Calendar', keywords: '予定 スケジュール 今日 日付', icon: CalendarDays, tint: 'ember' },
  stopwatch: { name: 'ストップウォッチ', english: 'Stopwatch', keywords: '計測 ラップ', icon: TimerReset, tint: 'silver' },
  convert: { name: '単位変換', english: 'Converter', keywords: '長さ 温度 速度 容積 換算', icon: Ruler, tint: 'sage' },
  random: { name: 'ランダム', english: 'Random', keywords: '抽選 サイコロ コイン ルーレット 乱数', icon: Dice5, tint: 'sand' },
} as const;
export type AppId = keyof typeof apps;
export const appIds = Object.keys(apps) as AppId[];
export const home = { name: 'ホーム', english: 'Home', icon: House };
export const settings = { name: '設定', english: 'Settings', icon: Settings2 };
export type Route = AppId | 'home' | 'settings';
export const themes = [
  ['dark', 'ダーク'], ['light', 'ライト'], ['glass', 'ガラス'], ['mono', 'モノクロ'], ['system', 'システム'],
] as const;
export type Theme = typeof themes[number][0];
export const widgetNames = { timers: 'タイマー', calendar: '今日の予定', notes: '最近のメモ' } as const;
export type WidgetId = keyof typeof widgetNames;
export const widgetIds = Object.keys(widgetNames) as WidgetId[];

export interface Preferences {
  theme: Theme;
  sound: boolean;
  volume: number;
  order: AppId[];
  widgets: WidgetId[];
  visible: WidgetId[];
  usage: Partial<Record<AppId, number>>;
}

export const defaultPreferences: Preferences = {
  theme: 'dark', sound: false, volume: 0.55, order: appIds,
  widgets: widgetIds, visible: widgetIds, usage: {},
};

export function isPreferences(value: unknown): value is Preferences {
  if (!value || typeof value !== 'object') return false;
  const { theme, sound, volume, order, widgets, visible, usage } = value as Partial<Preferences>;
  const subset = <T,>(input: T[] | undefined, source: T[]) => Array.isArray(input) &&
    new Set(input).size === input.length && input.every((value) => source.includes(value));
  return themes.some(([id]) => id === theme) && typeof sound === 'boolean' &&
    typeof volume === 'number' && Number.isFinite(volume) && volume >= 0 && volume <= 1 &&
    subset(order, appIds) && order?.length === appIds.length && subset(widgets, widgetIds) &&
    widgets?.length === widgetIds.length && subset(visible, widgetIds) && Boolean(usage) &&
    typeof usage === 'object' && !Array.isArray(usage) &&
    Object.entries(usage ?? {}).every(([id, count]) => appIds.includes(id as AppId) &&
      typeof count === 'number' && Number.isSafeInteger(count) && count >= 0);
}
