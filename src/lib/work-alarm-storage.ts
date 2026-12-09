import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TimeWindow } from './work-alarm-schedule';

export type WorkTask = {
  title: string;
  /** 止めた直後に表示する「最初の一歩」（例：机に教科書を開く） */
  firstStep: string;
};

/** 予約済みのアラーム1回分（同じ時刻から連続して鳴る通知のまとまり）。 */
export type ScheduledRing = {
  ringAt: number;
  notificationIds: string[];
  isTest?: boolean;
};

/** started：始めた／failed：できなかった（本人の申告）／missed：止めなかった */
export type TrialResult = 'started' | 'failed' | 'missed';

export type TrialLog = {
  ringAt: number;
  stoppedAt: number | null;
  result: TrialResult;
  shakeTarget: number;
  isTest?: boolean;
};

export type WorkAlarmState = {
  task: WorkTask;
  window: TimeWindow;
  /** 時間帯の中で鳴らすかどうか */
  enabled: boolean;
  rings: ScheduledRing[];
  /** 振って止めた後、「始めた／できなかった」をまだ選んでいないアラーム */
  stopped: { ringAt: number; stoppedAt: number; isTest?: boolean } | null;
  logs: TrialLog[];
};

const STORAGE_KEY = 'work-alarm-v1';

export const DEFAULT_STATE: WorkAlarmState = {
  task: { title: '', firstStep: '' },
  window: { start: '13:00', end: '18:00', intervalMin: 60 },
  enabled: false,
  rings: [],
  stopped: null,
  logs: [],
};

export async function loadState(): Promise<WorkAlarmState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<WorkAlarmState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      task: { ...DEFAULT_STATE.task, ...parsed.task },
      window: { ...DEFAULT_STATE.window, ...parsed.window },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export async function saveState(state: WorkAlarmState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
