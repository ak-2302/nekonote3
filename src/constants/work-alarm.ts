/**
 * 作業アラーム（案1：振るまで止まらないアラーム）の設定値。
 * 振る回数・強さ・音は、アプリの「作業」タブから変えられる（ここにあるのは初期値と上限・下限）。
 * 通知の件数を変えるときは、iOSのローカル通知の予約上限（64件）を超えないように注意する。
 */

/** 止めるのに必要な振る回数（初期値・最小・最大）。 */
export const DEFAULT_SHAKE_TARGET = 10;
export const MIN_SHAKE_TARGET = 10;
export const MAX_SHAKE_TARGET = 300;

/**
 * 1回の「振り」と数える加速度の大きさ（単位はg。静止しているときは約1g）。
 * 大きくするほど、大きく・速く振らないと数えない。
 */
export const DEFAULT_THRESHOLD_G = 1.8;
export const MIN_THRESHOLD_G = 1.2;
export const MAX_THRESHOLD_G = 4.0;

/** 振りの強さの目安（設定画面のボタン）。 */
export const STRENGTH_PRESETS = [
  { label: '小さめ', g: 1.5 },
  { label: 'ふつう', g: 1.8 },
  { label: '大きく', g: 2.3 },
  { label: 'とても大きく', g: 2.8 },
] as const;

/** 1回数えた後、次を数えるまでの最短の間隔（同じ振りを二重に数えないため）。 */
export const SHAKE_COOLDOWN_MS = 250;

/** 1回のアラームで連続して予約する通知の件数と間隔。止めるまでこの間隔で鳴り直す。 */
export const CHAIN_COUNT = 6;
export const CHAIN_INTERVAL_SEC = 30;

/** 先まで予約しておくアラームの回数。CHAIN_COUNT × この値 ＝ 予約する通知の件数（今は48件）。 */
export const MAX_UPCOMING_RINGS = 8;

/** 鳴り始めてからこの時間が過ぎても止めていなければ、「止めなかった」として記録する。 */
export const MISSED_AFTER_MIN = 30;

/** Androidの通知チャンネル（毎日アラームの daily-alarm とは別にする）。 */
export const WORK_ALARM_CHANNEL_ID = 'work-alarm';
