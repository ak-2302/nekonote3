/**
 * Androidの全画面アラーム（ローカルのネイティブモジュール）。
 * iPhone や Expo Go ではネイティブ部分が無いので null になり、呼び出し側は通常の通知を使う。
 */
import { Platform, requireOptionalNativeModule } from 'expo';

type WorkAlarmFullScreenModule = {
  canUseFullScreenIntent(): boolean;
  canScheduleExactAlarms(): boolean;
  openFullScreenIntentSettings(): void;
  schedule(id: string, triggerAtMs: number, title: string, body: string, deepLink: string): void;
  cancel(id: string): void;
  stopRinging(): void;
  releaseLockScreen(): void;
};

const NativeModule =
  Platform.OS === 'android' ? requireOptionalNativeModule<WorkAlarmFullScreenModule>('WorkAlarmFullScreen') : null;

export default NativeModule;
