import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';

const ALARM_CHANNEL_ID = 'daily-alarm';
const ALARM_DATA_KEY = 'nekonote3DailyAlarm';

type ScheduledAlarm = {
  identifier: string;
  hour: number;
  minute: number;
};

async function configureNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
      name: 'アラーム',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 500, 250, 500],
      enableVibrate: true,
      bypassDnd: false,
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

  if (Platform.OS === 'android') {
    let exactPermission = await Notifications.getExactAlarmPermissionsAsync();
    if (!exactPermission.granted) {
      exactPermission = await Notifications.requestExactAlarmPermissionsAsync();
    }
    if (!exactPermission.granted) {
      throw new Error('正確なアラームの権限が必要です。設定で「アラームとリマインダー」を許可してください。');
    }
  }
}

async function findScheduledAlarm(): Promise<ScheduledAlarm | null> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const alarm = scheduled.find((item) => item.content.data?.[ALARM_DATA_KEY] === true);
  if (!alarm) return null;

  const trigger = alarm.trigger;
  if (trigger && 'hour' in trigger && 'minute' in trigger) {
    return {
      identifier: alarm.identifier,
      hour: Number(trigger.hour),
      minute: Number(trigger.minute),
    };
  }

  const savedTime = alarm.content.data?.time;
  if (typeof savedTime === 'string' && /^\d{2}:\d{2}$/.test(savedTime)) {
    const [hour, minute] = savedTime.split(':').map(Number);
    return { identifier: alarm.identifier, hour, minute };
  }
  return null;
}

export default function HomeScreen() {
  const [time, setTime] = useState('07:00');
  const [alarm, setAlarm] = useState<ScheduledAlarm | null>(null);
  const [busy, setBusy] = useState(true);

  const refreshAlarm = useCallback(async () => {
    try {
      setAlarm(await findScheduledAlarm());
    } catch {
      setAlarm(null);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refreshAlarm();
  }, [refreshAlarm]);

  const setDailyAlarm = async () => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    if (!match) {
      Alert.alert('時刻を確認', '時刻を「07:30」の形式で入力してください。');
      return;
    }
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) {
      Alert.alert('時刻を確認', '時刻は00:00から23:59の範囲で入力してください。');
      return;
    }

    setBusy(true);
    try {
      await configureNotifications();
      const previous = await findScheduledAlarm();
      if (previous) await Notifications.cancelScheduledNotificationAsync(previous.identifier);

      const identifier = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'アラーム',
          body: '設定した時刻になりました。',
          priority: Notifications.AndroidNotificationPriority.MAX,
          vibrate: [0, 500, 250, 500],
          data: { [ALARM_DATA_KEY]: true, time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: ALARM_CHANNEL_ID,
          delivery: 'alarmClock',
        },
      });
      setAlarm({ identifier, hour, minute });
      Alert.alert('設定完了', `毎日 ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} に通知音が鳴ります。`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'アラームを設定できませんでした。';
      Alert.alert('設定できませんでした', message);
    } finally {
      setBusy(false);
    }
  };

  const cancelAlarm = async () => {
    if (!alarm) return;
    setBusy(true);
    try {
      await Notifications.cancelScheduledNotificationAsync(alarm.identifier);
      setAlarm(null);
    } catch {
      Alert.alert('解除できませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const testAlarm = async () => {
    setBusy(true);
    try {
      await configureNotifications();
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'アラームのテスト',
          body: '通知音が鳴ることを確認してください。',
          priority: Notifications.AndroidNotificationPriority.MAX,
          vibrate: [0, 500, 250, 500],
          data: { testAlarm: true },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(Date.now() + 10_000),
          channelId: ALARM_CHANNEL_ID,
          delivery: 'alarmClock',
        },
      });
      Alert.alert('テストを予約しました', '10秒後に通知音が鳴ります。アプリを閉じてお待ちください。');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'テスト通知を予約できませんでした。';
      Alert.alert('テストできませんでした', message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>NEKONOTE ALARM</Text>
      <Text style={styles.title}>毎日のアラーム</Text>
      <Text style={styles.description}>アプリを閉じていても、指定時刻に通知音でお知らせします。</Text>

      <View style={styles.card}>
        <Text style={styles.label}>鳴らす時刻（24時間表記）</Text>
        <View style={styles.timeRow}>
          <TextInput
            accessibilityLabel="アラーム時刻"
            value={time}
            onChangeText={setTime}
            keyboardType="numbers-and-punctuation"
            placeholder="07:00"
            maxLength={5}
            style={styles.timeInput}
          />
          <Text style={styles.timeSuffix}>毎日</Text>
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void setDailyAlarm()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>アラームを設定</Text>}
        </Pressable>
        {alarm ? (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void cancelAlarm()} style={styles.cancelButton}>
            <Text style={styles.cancelText}>設定を解除</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void testAlarm()} style={styles.testButton}>
          <Text style={styles.testText}>10秒後にテスト通知</Text>
        </Pressable>
      </View>

      <View style={styles.status}>
        <View style={[styles.statusDot, alarm ? styles.statusActive : null]} />
        <Text style={styles.statusText}>
          {busy ? '確認中…' : alarm ? `設定中：毎日 ${String(alarm.hour).padStart(2, '0')}:${String(alarm.minute).padStart(2, '0')}` : 'アラームは未設定です'}
        </Text>
      </View>
      <Text style={styles.note}>端末の通知音量・サイレント設定に従います。Androidの「アラームとリマインダー」権限を有効にしてください。</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: '#f5f7fb' },
  eyebrow: { color: '#5470d6', fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  title: { marginTop: 10, color: '#15213b', fontSize: 30, fontWeight: '700' },
  description: { marginTop: 10, color: '#65708a', fontSize: 15, lineHeight: 23 },
  card: { marginTop: 28, padding: 20, borderRadius: 22, backgroundColor: '#ffffff', shadowColor: '#15213b', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  label: { color: '#49546c', fontSize: 14, fontWeight: '600' },
  timeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 18 },
  timeInput: { minWidth: 150, paddingVertical: 4, color: '#15213b', fontSize: 48, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timeSuffix: { marginLeft: 12, color: '#8390a8', fontSize: 16 },
  primaryButton: { minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#526bd3' },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.65 },
  cancelButton: { alignItems: 'center', paddingTop: 16 },
  cancelText: { color: '#bd4254', fontSize: 14, fontWeight: '600' },
  testButton: { alignItems: 'center', paddingTop: 16 },
  testText: { color: '#526bd3', fontSize: 14, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  statusDot: { width: 9, height: 9, marginRight: 9, borderRadius: 5, backgroundColor: '#aab2c1' },
  statusActive: { backgroundColor: '#31a775' },
  statusText: { color: '#49546c', fontSize: 14, fontWeight: '600' },
  note: { marginTop: 16, color: '#8791a4', fontSize: 12, lineHeight: 18 },
});
