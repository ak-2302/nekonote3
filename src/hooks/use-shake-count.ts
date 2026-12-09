import { Accelerometer } from 'expo-sensors';
import { useEffect, useState } from 'react';

import { SHAKE_COOLDOWN_MS, SHAKE_THRESHOLD_G } from '@/constants/work-alarm';

/**
 * スマホを振った回数を数える。
 * 加速度の大きさ（静止時は約1g）が SHAKE_THRESHOLD_G を超えたら1回と数え、
 * その後 SHAKE_COOLDOWN_MS の間は数えない（1回の振りを二重に数えないため）。
 * 数え直すときは、このフックを使うコンポーネントに key を付けて作り直す。
 */
export function useShakeCount(active: boolean) {
  const [count, setCount] = useState(0);
  /** null：確認中／false：加速度センサーが使えない（シミュレーターなど） */
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let subscription: { remove: () => void } | null = null;
    let lastShakeAt = 0;

    void Accelerometer.isAvailableAsync().then((ok) => {
      if (cancelled) return;
      setAvailable(ok);
      if (!ok) return;
      Accelerometer.setUpdateInterval(50);
      subscription = Accelerometer.addListener(({ x, y, z }) => {
        const g = Math.sqrt(x * x + y * y + z * z);
        const now = Date.now();
        if (g > SHAKE_THRESHOLD_G && now - lastShakeAt > SHAKE_COOLDOWN_MS) {
          lastShakeAt = now;
          setCount((c) => c + 1);
        }
      });
    });

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [active]);

  return { count, available };
}
