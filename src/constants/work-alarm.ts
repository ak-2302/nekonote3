/**
 * 作業アラーム（案1：振るまで止まらないアラーム）の設定値。
 * 値を変えるときは、iOSのローカル通知の予約上限（64件）を超えないように注意する。
 */

/** 止めるのに必要な振る回数。本番は20〜30回、開発中のテストは10回。 */
export const SHAKE_TARGET = 10;

/** 1回の「振り」と数える加速度の大きさ（単位はg。静止しているときは約1g）。 */
export const SHAKE_THRESHOLD_G = 1.8;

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
