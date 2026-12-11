import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { findDueRing, isWorkAlarmNotification } from '@/lib/work-alarm';
import { loadState } from '@/lib/work-alarm-storage';

const WORK_ROUTE = '/work' as Href;
const POLL_INTERVAL_MS = 3000;

/**
 * 作業アラームの画面へ自動で移動させる（画面には何も表示しない）。
 * ・作業アラームの通知をタップしたとき
 * ・アプリを前面に出している間に作業アラームの通知が届いたとき
 * ・アプリを開いたときに、鳴っている（まだ止めていない）アラームがあるとき
 * ・アプリを操作している最中にアラームの時刻になったとき（3秒ごとに確認する。
 *   Androidの全画面アラームは、操作中は通知を出さず、アプリ側に任せるため）
 */
export function WorkAlarmWatcher() {
  const navigationState = useRootNavigationState();
  const ready = Boolean(navigationState?.key);

  useEffect(() => {
    if (!ready) return;

    const goToWorkIfNeeded = async () => {
      const state = await loadState();
      if (findDueRing(state) || state.stopped) router.navigate(WORK_ROUTE);
    };

    const last = Notifications.getLastNotificationResponse();
    if (last && isWorkAlarmNotification(last.notification)) {
      Notifications.clearLastNotificationResponse();
      router.navigate(WORK_ROUTE);
    } else {
      void goToWorkIfNeeded();
    }

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (isWorkAlarmNotification(response.notification)) router.navigate(WORK_ROUTE);
    });
    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      if (isWorkAlarmNotification(notification)) router.navigate(WORK_ROUTE);
    });
    // 操作中の確認では、鳴っているアラームがあるときだけ移動する（記録待ちのときに何度も戻されないように）
    const goToWorkIfRinging = async () => {
      if (findDueRing(await loadState())) router.navigate(WORK_ROUTE);
    };
    let timer: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (!timer) timer = setInterval(() => void goToWorkIfRinging(), POLL_INTERVAL_MS);
    };
    const stopPolling = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    if (AppState.currentState === 'active') startPolling();

    const appStateSub = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void goToWorkIfNeeded();
        startPolling();
      } else {
        stopPolling();
      }
    });

    return () => {
      responseSub.remove();
      receivedSub.remove();
      appStateSub.remove();
      stopPolling();
    };
  }, [ready]);

  return null;
}
