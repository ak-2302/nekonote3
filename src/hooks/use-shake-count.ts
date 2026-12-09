import { Accelerometer } from 'expo-sensors';
import { useEffect, useState } from 'react';

import { SHAKE_COOLDOWN_MS } from '@/constants/work-alarm';

/**
 * スマホを振った回数を数える。
 * 加速度の大きさ（静止時は約1g）が thresholdG を超えたら1回と数え、
 * その後 SHAKE_COOLDOWN_MS の間は数えない（1回の振りを二重に数えないため）。
 * 数え直すときは、このフックを使うコンポーネントに key を付けて作り直す。
 *
 * 調整用に、今の加速度（currentG）と、これまでの最大（peakG）も返す。
 */
export function useShakeCount(active: boolean, thresholdG: number) {
  const [count, setCount] = useState(0);
  /** null：確認中／false：加速度センサーが使えない（シミュレーターなど） */
  const [available, setAvailable] = useState<boolean | null>(null);
  const [meter, setMeter] = useState({ currentG: 1, peakG: 1 });

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let subscription: { remove: () => void } | null = null;
    let lastShakeAt = 0;
    let lastMeterAt = 0;
    let peak = 0;

    void Accelerometer.isAvailableAsync().then((ok) => {
      if (cancelled) return;
      setAvailable(ok);
      if (!ok) return;
      Accelerometer.setUpdateInterval(50);
      subscription = Accelerometer.addListener(({ x, y, z }) => {
        const g = Math.sqrt(x * x + y * y + z * z);
        const now = Date.now();
        peak = Math.max(peak, g);
        if (g > thresholdG && now - lastShakeAt > SHAKE_COOLDOWN_MS) {
          lastShakeAt = now;
          setCount((c) => c + 1);
        }
        // 画面の更新は0.1秒に1回まで
        if (now - lastMeterAt > 100) {
          lastMeterAt = now;
          setMeter({ currentG: g, peakG: peak });
        }
      });
    });

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [active, thresholdG]);

  return { count, available, ...meter };
}
