import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AlarmMission } from '@/components/work-alarm/alarm-mission';
import { FullScreenStatus } from '@/components/work-alarm/full-screen-status';
import { ShakePractice } from '@/components/work-alarm/shake-practice';
import { SoundPicker } from '@/components/work-alarm/sound-picker';
import { TrialStats } from '@/components/work-alarm/trial-stats';
import {
  MAX_SHAKE_TARGET,
  MAX_THRESHOLD_G,
  MAX_UPCOMING_RINGS,
  MIN_SHAKE_TARGET,
  MIN_THRESHOLD_G,
  STRENGTH_PRESETS,
} from '@/constants/work-alarm';
import { soundLabel, type SoundId } from '@/lib/alarm-sounds';
import { deleteCustomSound } from '@/lib/custom-sound';
import {
  cancelUpcoming,
  ensureNotificationReady,
  findDueRing,
  findNextRing,
  recordResult,
  refreshSchedule,
  scheduleTestRing,
  stopRing,
} from '@/lib/work-alarm';
import { formatHHMM, validateWindow } from '@/lib/work-alarm-schedule';
import {
  loadState,
  saveState,
  type CustomSound,
  type MissionSettings,
  type TrialLog,
  type WorkAlarmState,
} from '@/lib/work-alarm-storage';

const RESULT_LABEL: Record<TrialLog['result'], string> = {
  started: '始めた',
  failed: 'できなかった',
  missed: '止めなかった',
};

function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${formatHHMM(d)}`;
}

type Draft = {
  title: string;
  firstStep: string;
  start: string;
  end: string;
  interval: string;
  shakeTarget: string;
  thresholdG: string;
  soundId: SoundId;
  customSound: CustomSound | null;
};

function toDraft(state: WorkAlarmState): Draft {
  return {
    title: state.task.title,
    firstStep: state.task.firstStep,
    start: state.window.start,
    end: state.window.end,
    interval: String(state.window.intervalMin),
    shakeTarget: String(state.settings.shakeTarget),
    thresholdG: state.settings.thresholdG.toFixed(1),
    soundId: state.settings.soundId,
    customSound: state.settings.customSound,
  };
}

/** 入力中の値から止め方の設定を作る。範囲外ならエラーを投げる。 */
function readSettings(draft: Draft): MissionSettings {
  const shakeTarget = Number(draft.shakeTarget);
  if (!Number.isInteger(shakeTarget) || shakeTarget < MIN_SHAKE_TARGET || shakeTarget > MAX_SHAKE_TARGET) {
    throw new Error(`振る回数は${MIN_SHAKE_TARGET}〜${MAX_SHAKE_TARGET}の整数にしてください。`);
  }
  const thresholdG = Number(draft.thresholdG);
  if (!Number.isFinite(thresholdG) || thresholdG < MIN_THRESHOLD_G || thresholdG > MAX_THRESHOLD_G) {
    throw new Error(`振りの強さは${MIN_THRESHOLD_G}〜${MAX_THRESHOLD_G}gにしてください。`);
  }
  return {
    shakeTarget,
    thresholdG: Math.round(thresholdG * 10) / 10,
    soundId: draft.soundId === 'custom' && !draft.customSound ? 'beep' : draft.soundId,
    customSound: draft.customSound,
  };
}

/** 作業アラーム（案1）の画面。設定 → 鳴っている（振る）→ タスク表示と記録、を1つの画面で切り替える。 */
export default function WorkScreen() {
  const [state, setState] = useState<WorkAlarmState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const update = useCallback(async (next: WorkAlarmState) => {
    await saveState(next);
    setState(next);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void (async () => {
        const loaded = await refreshSchedule(await loadState());
        await saveState(loaded);
        if (!alive) return;
        setState(loaded);
        setDraft(toDraft(loaded));
      })();
      const timer = setInterval(() => setNow(Date.now()), 1000);
      return () => {
        alive = false;
        clearInterval(timer);
        setPracticing(false);
      };
    }, []),
  );

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      Alert.alert('うまくいきませんでした', error instanceof Error ? error.message : 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const dueRing = state && !state.stopped ? findDueRing(state, now) : null;
  const onMissionComplete = useCallback(() => {
    if (!state || !dueRing) return;
    void stopRing(state, dueRing).then(update);
  }, [state, dueRing, update]);

  if (!state || !draft) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  // 1. 鳴っている：振って止める
  if (dueRing) {
    return <AlarmMission key={dueRing.ringAt} task={state.task} settings={state.settings} onComplete={onMissionComplete} />;
  }

  // 2. 止めた直後：タスクと最初の一歩を表示し、結果を記録する
  if (state.stopped) {
    const seconds = Math.max(0, Math.round((state.stopped.stoppedAt - state.stopped.ringAt) / 1000));
    return (
      <View style={styles.container}>
        <Text style={styles.eyebrow}>STOPPED</Text>
        <Text style={styles.title}>{state.task.title || '作業'}</Text>
        <View style={styles.card}>
          <Text style={styles.label}>最初の一歩</Text>
          <Text style={styles.firstStep}>{state.task.firstStep || '（未入力）'}</Text>
        </View>
        <Text style={styles.note}>
          鳴ってから止めるまで：{seconds}秒{state.stopped.isTest ? '（テスト）' : ''}
        </Text>
        <Text style={styles.question}>作業を始められましたか？</Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void run(() => update(recordResult(state, 'started')))}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
          <Text style={styles.primaryButtonText}>始めた</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void run(() => update(recordResult(state, 'failed')))}
          style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>できなかった</Text>
        </Pressable>
      </View>
    );
  }

  // 3. 設定
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  /** 入力中の内容（タスク・止め方・音）を反映した状態を作る。前に選んだ音声ファイルは差し替え時に消す。 */
  const withDraft = (base: WorkAlarmState): WorkAlarmState => {
    const settings = readSettings(draft);
    if (base.settings.customSound && base.settings.customSound.uri !== settings.customSound?.uri) {
      deleteCustomSound(base.settings.customSound);
    }
    return { ...base, task: { title: draft.title.trim(), firstStep: draft.firstStep.trim() }, settings };
  };

  const saveAndEnable = () =>
    run(async () => {
      const window = { start: draft.start.trim(), end: draft.end.trim(), intervalMin: Number(draft.interval) };
      const error = validateWindow(window);
      if (error) throw new Error(error);
      const base = withDraft(state);
      const { exact } = await ensureNotificationReady();
      const cleared = await cancelUpcoming(base);
      const next = await refreshSchedule({ ...cleared, window, enabled: true }, exact);
      await update(next);
      const first = findNextRing(next);
      Alert.alert('設定しました', first ? `次は ${formatDateTime(first.ringAt)} に鳴ります。` : '時間帯の中で鳴らす時刻がありません。');
    });

  /** 止め方・音だけを保存する。時間帯が有効なら、通知の文面を合わせるため予約し直す。 */
  const saveSettings = () =>
    run(async () => {
      const base = withDraft(state);
      const next = base.enabled ? await refreshSchedule(await cancelUpcoming(base)) : base;
      await update(next);
      Alert.alert('保存しました', `${next.settings.shakeTarget}回・${next.settings.thresholdG.toFixed(1)}g・${soundLabel(next.settings)}`);
    });

  const disable = () =>
    run(async () => {
      const cleared = await cancelUpcoming(withDraft(state));
      await update({ ...cleared, enabled: false });
    });

  const test = () =>
    run(async () => {
      const next = await scheduleTestRing(withDraft(state));
      await update(next);
      Alert.alert('テストを予約しました', '10秒後に鳴ります。アプリを閉じて待つか、このまま待ってください。');
    });

  const nextRing = findNextRing(state, now);
  const draftG = Number(draft.thresholdG);
  const practiceG = Number.isFinite(draftG) && draftG >= MIN_THRESHOLD_G ? draftG : state.settings.thresholdG;

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>WORK ALARM</Text>
      <Text style={styles.title}>作業アラーム</Text>
      <Text style={styles.description}>
        やる気がある時間帯に鳴らします。スマホを{state.settings.shakeTarget}回振るまで止まりません。
      </Text>
      <FullScreenStatus />

      <View style={styles.card}>
        <Text style={styles.label}>タスク</Text>
        <TextInput value={draft.title} onChangeText={(title) => set({ title })} placeholder="例：レポートを書く" style={styles.input} />
        <Text style={[styles.label, styles.spaced]}>最初の一歩</Text>
        <TextInput
          value={draft.firstStep}
          onChangeText={(firstStep) => set({ firstStep })}
          placeholder="例：机でノートPCを開く"
          style={styles.input}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>止め方：振る回数（{MIN_SHAKE_TARGET}回以上）</Text>
        <View style={styles.row}>
          <TextInput
            value={draft.shakeTarget}
            onChangeText={(shakeTarget) => set({ shakeTarget })}
            keyboardType="number-pad"
            maxLength={3}
            style={[styles.input, styles.timeInput]}
          />
          <Text style={styles.rowText}>回</Text>
          {[10, 20, 30].map((n) => (
            <Pressable key={n} accessibilityRole="button" onPress={() => set({ shakeTarget: String(n) })} style={styles.smallChip}>
              <Text style={styles.smallChipText}>{n}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, styles.spaced]}>止め方：振りの大きさ（1回と数える強さ）</Text>
        <View style={styles.chips}>
          {STRENGTH_PRESETS.map((preset) => (
            <Pressable
              key={preset.label}
              accessibilityRole="button"
              onPress={() => set({ thresholdG: preset.g.toFixed(1) })}
              style={[styles.chip, Number(draft.thresholdG) === preset.g && styles.chipSelected]}>
              <Text style={[styles.chipText, Number(draft.thresholdG) === preset.g && styles.chipTextSelected]}>
                {preset.label} {preset.g.toFixed(1)}g
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <TextInput
            value={draft.thresholdG}
            onChangeText={(thresholdG) => set({ thresholdG })}
            keyboardType="decimal-pad"
            maxLength={4}
            style={[styles.input, styles.timeInput]}
          />
          <Text style={styles.rowText}>g（{MIN_THRESHOLD_G}〜{MAX_THRESHOLD_G}）</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setPracticing((p) => !p)} style={styles.inlineButton}>
          <Text style={styles.secondaryText}>{practicing ? '試し振りを閉じる' : '試し振りで強さを確かめる'}</Text>
        </Pressable>
        {practicing ? <ShakePractice thresholdG={practiceG} /> : null}

        <Text style={[styles.label, styles.spaced]}>アラーム音（アプリを開いているときの音）</Text>
        <SoundPicker
          soundId={draft.soundId}
          customSound={draft.customSound}
          onChange={(soundId, customSound) => set({ soundId, customSound })}
        />

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void saveSettings()}
          style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed, busy && styles.disabled]}>
          <Text style={styles.outlineButtonText}>止め方と音を保存</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>鳴らす時間帯（24時間表記）</Text>
        <View style={styles.row}>
          <TextInput
            value={draft.start}
            onChangeText={(start) => set({ start })}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="13:00"
            style={[styles.input, styles.timeInput]}
          />
          <Text style={styles.rowText}>〜</Text>
          <TextInput
            value={draft.end}
            onChangeText={(end) => set({ end })}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="18:00"
            style={[styles.input, styles.timeInput]}
          />
        </View>
        <View style={styles.row}>
          <TextInput
            value={draft.interval}
            onChangeText={(interval) => set({ interval })}
            keyboardType="number-pad"
            maxLength={3}
            placeholder="60"
            style={[styles.input, styles.timeInput]}
          />
          <Text style={styles.rowText}>分おきに鳴らす</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void saveAndEnable()}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>保存して鳴らす</Text>}
        </Pressable>
        {state.enabled ? (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void disable()} style={styles.secondaryButton}>
            <Text style={styles.cancelText}>時間帯のアラームを止める</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void test()} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>10秒後にテストで鳴らす</Text>
        </Pressable>
      </View>

      <View style={styles.status}>
        <View style={[styles.statusDot, state.enabled ? styles.statusActive : null]} />
        <Text style={styles.statusText}>
          {nextRing
            ? `次は ${formatDateTime(nextRing.ringAt)}${nextRing.isTest ? '（テスト）' : ''}`
            : state.enabled
              ? '時間帯は有効です'
              : '時間帯のアラームは止めています'}
        </Text>
      </View>
      <Text style={styles.note}>
        先の{MAX_UPCOMING_RINGS}回分まで予約します。アプリを開くたびに足りない分を予約し直すので、ときどき開いてください。
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>記録（条件ごと・テストを除く）</Text>
        <Text style={styles.note}>目標：6〜10回のうち、失敗を1回以下</Text>
        <TrialStats logs={state.logs} />
        <Text style={[styles.label, styles.spaced]}>最近の記録</Text>
        {state.logs
          .slice(-10)
          .reverse()
          .map((log) => (
            <Text key={`${log.ringAt}-${log.result}`} style={styles.logRow}>
              {formatDateTime(log.ringAt)}　{RESULT_LABEL[log.result]}
              {log.stoppedAt ? `（${Math.round((log.stoppedAt - log.ringAt) / 1000)}秒で停止）` : ''}　{log.shakeTarget}回
              {log.thresholdG ? `・${log.thresholdG.toFixed(1)}g` : ''}
              {log.isTest ? '［テスト］' : ''}
            </Text>
          ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f7fb' },
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: '#f5f7fb' },
  scroll: { paddingHorizontal: 24, paddingTop: 72, paddingBottom: 48, backgroundColor: '#f5f7fb' },
  eyebrow: { color: '#5470d6', fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  title: { marginTop: 10, color: '#15213b', fontSize: 30, fontWeight: '700' },
  description: { marginTop: 10, color: '#65708a', fontSize: 15, lineHeight: 23 },
  card: { marginTop: 20, padding: 20, borderRadius: 22, backgroundColor: '#ffffff', shadowColor: '#15213b', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  label: { color: '#49546c', fontSize: 14, fontWeight: '600' },
  spaced: { marginTop: 20 },
  input: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#f0f2f8', color: '#15213b', fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  timeInput: { minWidth: 80, textAlign: 'center', fontVariant: ['tabular-nums'] },
  rowText: { marginTop: 8, marginHorizontal: 10, color: '#49546c', fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#f0f2f8' },
  chipSelected: { backgroundColor: '#526bd3' },
  chipText: { color: '#49546c', fontSize: 14, fontWeight: '600' },
  chipTextSelected: { color: '#ffffff' },
  smallChip: { marginTop: 8, marginRight: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#f0f2f8' },
  smallChipText: { color: '#526bd3', fontSize: 14, fontWeight: '700' },
  inlineButton: { paddingVertical: 8 },
  primaryButton: { minHeight: 54, marginTop: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#526bd3' },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  outlineButton: { minHeight: 48, marginTop: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1.5, borderColor: '#526bd3' },
  outlineButtonText: { color: '#526bd3', fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.65 },
  secondaryButton: { alignItems: 'center', paddingTop: 16 },
  secondaryText: { color: '#526bd3', fontSize: 15, fontWeight: '600' },
  cancelText: { color: '#bd4254', fontSize: 14, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  statusDot: { width: 9, height: 9, marginRight: 9, borderRadius: 5, backgroundColor: '#aab2c1' },
  statusActive: { backgroundColor: '#31a775' },
  statusText: { color: '#49546c', fontSize: 14, fontWeight: '600' },
  note: { marginTop: 8, color: '#8791a4', fontSize: 12, lineHeight: 18 },
  firstStep: { marginTop: 8, color: '#15213b', fontSize: 22, fontWeight: '700', lineHeight: 30 },
  question: { marginTop: 32, color: '#15213b', fontSize: 18, fontWeight: '700' },
  logRow: { marginTop: 6, color: '#49546c', fontSize: 13 },
});
