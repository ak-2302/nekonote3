/**
 * 鳴らす時刻の計算（画面や通知に触らない純粋関数）。
 */

export type TimeWindow = {
  /** 開始時刻（例："13:00"） */
  start: string;
  /** 終了時刻（例："18:00"）。開始より後で、日付はまたがない。 */
  end: string;
  /** 時間帯の中で鳴らす間隔（分） */
  intervalMin: number;
};

export function parseHHMM(text: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function formatHHMM(date: Date | number): string {
  const d = new Date(date);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 入力に問題があればエラーメッセージを、なければ null を返す。 */
export function validateWindow(window: TimeWindow): string | null {
  const start = parseHHMM(window.start);
  const end = parseHHMM(window.end);
  if (!start || !end) return '時刻は「13:00」の形式で入力してください。';
  if (start.hour * 60 + start.minute >= end.hour * 60 + end.minute) {
    return '終了は開始より後の時刻にしてください（日付をまたぐ時間帯には未対応です）。';
  }
  if (!Number.isInteger(window.intervalMin) || window.intervalMin < 5) {
    return '間隔は5分以上の整数にしてください。';
  }
  return null;
}

/**
 * now より後で時間帯に入る「鳴らす時刻」を、近い順に最大 maxCount 件返す（ミリ秒）。
 * 開始時刻から intervalMin ごとに、終了時刻まで（終了時刻ちょうども含む）鳴らす。
 */
export function computeRingTimes(now: Date, window: TimeWindow, maxCount: number, maxDays = 3): number[] {
  if (validateWindow(window)) return [];
  const start = parseHHMM(window.start)!;
  const end = parseHHMM(window.end)!;
  const stepMs = window.intervalMin * 60_000;
  const result: number[] = [];

  for (let day = 0; day < maxDays && result.length < maxCount; day++) {
    const startMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, start.hour, start.minute).getTime();
    const endMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, end.hour, end.minute).getTime();
    for (let t = startMs; t <= endMs && result.length < maxCount; t += stepMs) {
      if (t > now.getTime()) result.push(t);
    }
  }
  return result;
}
