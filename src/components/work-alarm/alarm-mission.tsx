import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { useShakeCount } from '@/hooks/use-shake-count';
import { resolveSound } from '@/lib/alarm-sounds';
import { stopFullScreenRinging } from '@/lib/work-alarm';
import type { MissionSettings, WorkTask } from '@/lib/work-alarm-storage';

/** ループ再生を始める（React Compilerの都合で、プレイヤーの設定変更はコンポーネントの外で行う）。 */
function startLooping(player: AudioPlayer) {
  player.loop = true;
  player.play();
}

function stopPlaying(player: AudioPlayer) {
  try {
    player.pause();
  } catch {
    // プレイヤーがすでに解放されている場合は無視する
  }
}

type Props = {
  task: WorkTask;
  settings: MissionSettings;
  onComplete: () => void;
};

/**
 * アラームが鳴っている画面。音をループ再生し、設定した回数だけ振ったら onComplete を呼ぶ。
 * 数え直すときは key を変えて作り直す。
 */
export function AlarmMission({ task, settings, onComplete }: Props) {
  const player = useAudioPlayer(resolveSound(settings));
  const target = settings.shakeTarget;
  const { count, available } = useShakeCount(true, settings.thresholdG);
  const shown = Math.min(count, target);
  const done = count >= target;

  // Androidの全画面アラームの音（端末のアラーム音）は止め、アプリで選んだ音だけを鳴らす。
  // 振っている途中で画面を消し、次のアラームが来た後に戻ってきたときも同じようにする
  useEffect(() => {
    stopFullScreenRinging();
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') stopFullScreenRinging();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' });
    startLooping(player);
    return () => stopPlaying(player);
  }, [player]);

  useEffect(() => {
    if (!done) return;
    stopPlaying(player);
    onComplete();
  }, [done, onComplete, player]);

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>WORK ALARM</Text>
      <Text style={styles.title}>{task.title ? `「${task.title}」の時間です` : '作業の時間です'}</Text>
      <Text style={styles.description}>スマホを{target}回振ると止まります。</Text>

      <Text style={styles.count}>
        {shown}
        <Text style={styles.countTotal}> / {target}</Text>
      </Text>
      <View style={styles.progressTrack}>
        <View style={[styles.progressBar, { width: `${(shown / target) * 100}%` }]} />
      </View>

      {available === false ? (
        <View style={styles.fallback}>
          <Text style={styles.note}>この端末では振ったことを数えられません（シミュレーターなど）。確認用に、ボタンで止められます。</Text>
          <Pressable accessibilityRole="button" onPress={onComplete} style={styles.fallbackButton}>
            <Text style={styles.fallbackText}>止める（確認用）</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: '#1c2440' },
  eyebrow: { color: '#9fb0f0', fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  title: { marginTop: 10, color: '#ffffff', fontSize: 28, fontWeight: '700' },
  description: { marginTop: 10, color: '#c9d1ea', fontSize: 16, lineHeight: 24 },
  count: { marginTop: 40, color: '#ffffff', fontSize: 96, fontWeight: '800', fontVariant: ['tabular-nums'] },
  countTotal: { color: '#8a96bd', fontSize: 40, fontWeight: '700' },
  progressTrack: { height: 14, marginTop: 16, borderRadius: 7, backgroundColor: '#323d63', overflow: 'hidden' },
  progressBar: { height: '100%', borderRadius: 7, backgroundColor: '#7c93ff' },
  fallback: { marginTop: 32 },
  note: { color: '#c9d1ea', fontSize: 13, lineHeight: 20 },
  fallbackButton: { marginTop: 12, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: '#323d63' },
  fallbackText: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
});
