import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useShakeCount } from '@/hooks/use-shake-count';

type Props = { thresholdG: number };

/** 振りの強さの調整用。今の加速度・最大値・数えた回数を表示する。 */
export function ShakePractice({ thresholdG }: Props) {
  const [round, setRound] = useState(0);
  return (
    <View>
      <PracticeMeter key={round} thresholdG={thresholdG} />
      <Pressable accessibilityRole="button" onPress={() => setRound((r) => r + 1)} style={styles.reset}>
        <Text style={styles.resetText}>数え直す</Text>
      </Pressable>
    </View>
  );
}

function PracticeMeter({ thresholdG }: Props) {
  const { count, available, currentG, peakG } = useShakeCount(true, thresholdG);
  if (available === false) {
    return <Text style={styles.note}>この端末では加速度センサーが使えません。</Text>;
  }
  const ratio = Math.min(1, currentG / (thresholdG * 1.5));
  return (
    <View>
      <View style={styles.row}>
        <Metric label="数えた回数" value={`${count}回`} />
        <Metric label="今の強さ" value={`${currentG.toFixed(1)}g`} />
        <Metric label="最大" value={`${peakG.toFixed(1)}g`} />
      </View>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${ratio * 100}%` }, currentG > thresholdG && styles.barOver]} />
        <View style={[styles.marker, { left: `${(1 / 1.5) * 100}%` }]} />
      </View>
      <Text style={styles.note}>縦線が今の設定（{thresholdG.toFixed(1)}g）。これを超えると1回と数えます。</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  metric: { flex: 1 },
  metricLabel: { color: '#8791a4', fontSize: 12 },
  metricValue: { marginTop: 2, color: '#15213b', fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  track: { height: 12, marginTop: 12, borderRadius: 6, backgroundColor: '#e6e9f2', overflow: 'hidden' },
  bar: { height: '100%', backgroundColor: '#9aa8d8' },
  barOver: { backgroundColor: '#526bd3' },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#bd4254' },
  note: { marginTop: 8, color: '#8791a4', fontSize: 12, lineHeight: 18 },
  reset: { alignItems: 'center', paddingTop: 12 },
  resetText: { color: '#526bd3', fontSize: 14, fontWeight: '600' },
});
