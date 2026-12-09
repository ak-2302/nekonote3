import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_SHAKE_TARGET, DEFAULT_THRESHOLD_G } from '@/constants/work-alarm';

import type { SoundId } from './alarm-sounds';
import type { TimeWindow } from './work-alarm-schedule';

export type WorkTask = {
  title: string;
  /** 止めた直後に表示する「最初の一歩」（例：机に教科書を開く） */
  firstStep: string;
};

/** アプリ内で選んだ音声ファイル（アプリの保存領域にコピーしたもの）。 */
export type CustomSound = { uri: string; name: string };

/** 止め方と音の設定。検証のため、試行ごとに記録にも残す。 */
export type MissionSettings = {
  /** 止めるのに必要な振る回数（10以上） */
  shakeTarget: number;
  /** 1回と数える加速度の大きさ（g） */
  thresholdG: number;
  soundId: SoundId;
  customSound: CustomSound | null;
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
  /** 古い記録には無い（そのときは初期値の1.8g） */
  thresholdG?: number;
  soundId?: SoundId;
  isTest?: boolean;
};

export type WorkAlarmState = {
  task: WorkTask;
  window: TimeWindow;
  settings: MissionSettings;
  /** 時間帯の中で鳴らすかどうか */
  enabled: boolean;
  rings: ScheduledRing[];
  /** 振って止めた後、「始めた／できなかった」をまだ選んでいないアラーム */
  stopped: { ringAt: number; stoppedAt: number; isTest?: boolean } | null;
  logs: TrialLog[];
};

const STORAGE_KEY = 'work-alarm-v1';

export const DEFAULT_SETTINGS: MissionSettings = {
  shakeTarget: DEFAULT_SHAKE_TARGET,
  thresholdG: DEFAULT_THRESHOLD_G,
  soundId: 'beep',
  customSound: null,
};

export const DEFAULT_STATE: WorkAlarmState = {
  task: { title: '', firstStep: '' },
  window: { start: '13:00', end: '18:00', intervalMin: 60 },
  settings: DEFAULT_SETTINGS,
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
      settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export async function saveState(state: WorkAlarmState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
