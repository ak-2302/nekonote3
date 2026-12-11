/**
 * 作業アラームの通知の予約・取り消しと、状態の更新。
 *
 * 仕組み：1回のアラームにつき、ローカル通知を CHAIN_INTERVAL_SEC 秒おきに CHAIN_COUNT 件まとめて予約する。
 * 通知を消してもアプリを閉じても、残りの通知が鳴り続ける。アプリで振って止めると、残りを取り消す。
 *
 * Androidのapk（開発ビルド・プレビュービルド）では、通知の代わりに全画面アラーム
 * （modules/work-alarm-fullscreen）で予約する。画面が消えている・ロック中なら、作業タブがロック画面の上に開く。
 * iPhone と Expo Go では、これまでどおり expo-notifications の通知で予約する。
 */

import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import FullScreenAlarm from '../../modules/work-alarm-fullscreen';

import {
  CHAIN_COUNT,
  CHAIN_INTERVAL_SEC,
  MAX_UPCOMING_RINGS,
  MISSED_AFTER_MIN,
  WORK_ALARM_CHANNEL_ID,
} from '@/constants/work-alarm';

import { computeRingTimes } from './work-alarm-schedule';
import type {
  MissionSettings,
  ScheduledRing,
  TrialLog,
  TrialResult,
  WorkAlarmState,
  WorkTask,
} from './work-alarm-storage';

/** 全画面アラームで予約した通知の id の頭に付ける目印。 */
const FULL_SCREEN_PREFIX = 'fs:';

/** Androidの全画面アラームが使えるか（Androidのapkでだけ true）。 */
export const isFullScreenAlarmSupported = FullScreenAlarm != null;

/** 通知の data に入れる目印。タップされた通知が作業アラームかどうかの判定に使う。 */
export const WORK_ALARM_DATA_KEY = 'workAlarm';

export function isWorkAlarmNotification(notification: Notifications.Notification): boolean {
  return notification.request.content.data?.[WORK_ALARM_DATA_KEY] === true;
}

/**
 * 通知チャンネルと権限を準備する。
 * Androidの正確なアラームの権限が使えない環境（Expo Goなど）では exact: false を返し、通常の通知で予約する。
 */
export async function ensureNotificationReady(): Promise<{ exact: boolean }> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(WORK_ALARM_CHANNEL_ID, {
      name: '作業アラーム',
      // eslint-disable-next-line import/namespace -- 型定義では export されている（tscは通る）。メンバーの index.tsx と同じ書き方
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 800, 400, 800],
      enableVibrate: true,
    });
  }

  const current = await Notifications.getPermissionsAsync();
  if (!current.granted) {
    const requested = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true },
    });
    if (!requested.granted) {
      throw new Error('通知を許可してください。端末の設定から通知を有効にできます。');
    }
  }

  if (Platform.OS !== 'android') return { exact: true };
  try {
    let exact = await Notifications.getExactAlarmPermissionsAsync();
    if (!exact.granted && exact.canAskAgain) {
      exact = await Notifications.requestExactAlarmPermissionsAsync();
    }
    return { exact: exact.granted };
  } catch {
    return { exact: false };
  }
}

async function scheduleRing(
  ringAt: number,
  task: WorkTask,
  settings: MissionSettings,
  exact: boolean,
  isTest = false,
): Promise<ScheduledRing> {
  const what = task.title ? `「${task.title}」の時間です。` : '作業の時間です。';
  const notificationIds: string[] = [];

  if (FullScreenAlarm) {
    const deepLink = Linking.createURL('work');
    for (let i = 0; i < CHAIN_COUNT; i++) {
      const id = `${FULL_SCREEN_PREFIX}${ringAt}:${i}`;
      FullScreenAlarm.schedule(
        id,
        ringAt + i * CHAIN_INTERVAL_SEC * 1000,
        i === 0 ? '作業アラーム' : '作業アラーム（止めるまで鳴ります）',
        `${what}スマホを${settings.shakeTarget}回振ると止まります。`,
        deepLink,
      );
      notificationIds.push(id);
    }
    return { ringAt, notificationIds, isTest };
  }

  for (let i = 0; i < CHAIN_COUNT; i++) {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: i === 0 ? '作業アラーム' : '作業アラーム（止めるまで鳴ります）',
        body: `${what}アプリを開いて、スマホを${settings.shakeTarget}回振ると止まります。`,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        vibrate: [0, 800, 400, 800],
        data: { [WORK_ALARM_DATA_KEY]: true, ringAt },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: ringAt + i * CHAIN_INTERVAL_SEC * 1000,
        channelId: WORK_ALARM_CHANNEL_ID,
        ...(exact ? { delivery: 'alarmClock' as const } : {}),
      },
    });
    notificationIds.push(id);
  }
  return { ringAt, notificationIds, isTest };
}

async function cancelRing(ring: ScheduledRing): Promise<void> {
  for (const id of ring.notificationIds) {
    try {
      if (id.startsWith(FULL_SCREEN_PREFIX)) {
        FullScreenAlarm?.cancel(id);
        continue;
      }
      await Notifications.cancelScheduledNotificationAsync(id);
      await Notifications.dismissNotificationAsync(id);
    } catch {
      // すでに配信・削除済みの通知は無視する
    }
  }
}

/** 記録1件。検証のため、そのときの振る回数・強さ・音も残す。 */
function makeLog(
  settings: MissionSettings,
  ringAt: number,
  stoppedAt: number | null,
  result: TrialResult,
  isTest?: boolean,
): TrialLog {
  return {
    ringAt,
    stoppedAt,
    result,
    shakeTarget: settings.shakeTarget,
    thresholdG: settings.thresholdG,
    soundId: settings.soundId,
    isTest,
  };
}

function isMissed(ring: ScheduledRing, now: number): boolean {
  return now - ring.ringAt >= MISSED_AFTER_MIN * 60_000;
}

/** 鳴り続けている全画面アラームの通知を消す（アプリ側で音を鳴らすときに、音が二重にならないように）。 */
export function stopFullScreenRinging(): void {
  try {
    FullScreenAlarm?.stopRinging();
  } catch {
    // 通知が無ければ何もしない
  }
}

/** 全画面表示の許可の状態。null：このビルドでは全画面アラームを使わない（iPhone・Expo Go）。 */
export function getFullScreenPermission(): { fullScreen: boolean; exact: boolean } | null {
  if (!FullScreenAlarm) return null;
  return { fullScreen: FullScreenAlarm.canUseFullScreenIntent(), exact: FullScreenAlarm.canScheduleExactAlarms() };
}

export function openFullScreenSettings(): void {
  FullScreenAlarm?.openFullScreenIntentSettings();
}

/** 鳴り始めていて、まだ止めていないアラーム（いちばん古いもの）。 */
export function findDueRing(state: WorkAlarmState, now = Date.now()): ScheduledRing | null {
  const due = state.rings
    .filter((ring) => ring.ringAt <= now && !isMissed(ring, now))
    .sort((a, b) => a.ringAt - b.ringAt);
  return due[0] ?? null;
}

/** これから鳴るアラーム（いちばん近いもの）。 */
export function findNextRing(state: WorkAlarmState, now = Date.now()): ScheduledRing | null {
  const upcoming = state.rings.filter((ring) => ring.ringAt > now).sort((a, b) => a.ringAt - b.ringAt);
  return upcoming[0] ?? null;
}

/**
 * アプリを開いたときなどに呼ぶ。
 * ・止めないまま MISSED_AFTER_MIN 分が過ぎたアラームを「止めなかった」として記録する
 * ・時間帯が有効なら、先の分を MAX_UPCOMING_RINGS 回まで予約し足す
 */
export async function refreshSchedule(state: WorkAlarmState, exact?: boolean): Promise<WorkAlarmState> {
  const now = Date.now();
  const missed = state.rings.filter((ring) => isMissed(ring, now));
  for (const ring of missed) await cancelRing(ring);

  let rings = state.rings.filter((ring) => !isMissed(ring, now));
  const logs = [
    ...state.logs,
    ...missed.map((ring) => makeLog(state.settings, ring.ringAt, null, 'missed', ring.isTest)),
  ];

  if (state.enabled) {
    const upcoming = rings.filter((ring) => !ring.isTest && ring.ringAt > now);
    const lack = MAX_UPCOMING_RINGS - upcoming.length;
    if (lack > 0) {
      const scheduledTimes = new Set(rings.map((ring) => ring.ringAt));
      const times = computeRingTimes(new Date(now), state.window, MAX_UPCOMING_RINGS)
        .filter((t) => !scheduledTimes.has(t))
        .slice(0, lack);
      if (times.length > 0) {
        const useExact = exact ?? (await ensureNotificationReady()).exact;
        for (const t of times) rings = [...rings, await scheduleRing(t, state.task, state.settings, useExact)];
      }
    }
  }

  return { ...state, rings, logs };
}

/** 時間帯や止め方の設定を変えたとき・止めたときに呼ぶ。これから鳴る分（テストを除く）を取り消す。 */
export async function cancelUpcoming(state: WorkAlarmState): Promise<WorkAlarmState> {
  const now = Date.now();
  const upcoming = state.rings.filter((ring) => !ring.isTest && ring.ringAt > now);
  for (const ring of upcoming) await cancelRing(ring);
  return { ...state, rings: state.rings.filter((ring) => !upcoming.includes(ring)) };
}

/** テスト用：10秒後に1回だけ鳴らす。 */
export async function scheduleTestRing(state: WorkAlarmState, afterSec = 10): Promise<WorkAlarmState> {
  const { exact } = await ensureNotificationReady();
  const ring = await scheduleRing(Date.now() + afterSec * 1000, state.task, state.settings, exact, true);
  return { ...state, rings: [...state.rings, ring] };
}

/** 振って止めたとき：残りの通知を取り消し、「始めた／できなかった」の入力待ちにする。 */
export async function stopRing(state: WorkAlarmState, ring: ScheduledRing): Promise<WorkAlarmState> {
  await cancelRing(ring);
  stopFullScreenRinging();
  // ロック画面の上に出していた場合は、それをやめてロック解除を求める（解除後にタスクが見える）
  FullScreenAlarm?.releaseLockScreen();
  return {
    ...state,
    rings: state.rings.filter((r) => r.ringAt !== ring.ringAt),
    stopped: { ringAt: ring.ringAt, stoppedAt: Date.now(), isTest: ring.isTest },
  };
}

/** 「始めた／できなかった」を記録する。 */
export function recordResult(state: WorkAlarmState, result: Exclude<TrialResult, 'missed'>): WorkAlarmState {
  if (!state.stopped) return state;
  const log = makeLog(state.settings, state.stopped.ringAt, state.stopped.stoppedAt, result, state.stopped.isTest);
  return { ...state, stopped: null, logs: [...state.logs, log] };
}
