import { StyleSheet, Text, View } from 'react-native';

import { DEFAULT_THRESHOLD_G } from '@/constants/work-alarm';
import type { TrialLog } from '@/lib/work-alarm-storage';

/** テストを除いた記録を、振る回数×強さの組み合わせごとに集計する（どの条件が効くかの比較用）。 */
export function TrialStats({ logs }: { logs: TrialLog[] }) {
  const groups = new Map<string, { target: number; g: number; trials: number; failures: number; stopSec: number[] }>();
  for (const log of logs) {
    if (log.isTest) continue;
    const g = log.thresholdG ?? DEFAULT_THRESHOLD_G;
    const key = `${log.shakeTarget}-${g}`;
    const group = groups.get(key) ?? { target: log.shakeTarget, g, trials: 0, failures: 0, stopSec: [] };
    group.trials += 1;
    if (log.result !== 'started') group.failures += 1;
    if (log.stoppedAt) group.stopSec.push((log.stoppedAt - log.ringAt) / 1000);
    groups.set(key, group);
  }
  const rows = [...groups.values()].sort((a, b) => a.target - b.target || a.g - b.g);
  if (rows.length === 0) return <Text style={styles.empty}>まだ記録がありません。</Text>;

  return (
    <View style={styles.table}>
      <View style={styles.row}>
        <Text style={[styles.cell, styles.head]}>条件</Text>
        <Text style={[styles.cellNum, styles.head]}>試行</Text>
        <Text style={[styles.cellNum, styles.head]}>失敗</Text>
        <Text style={[styles.cellNum, styles.head]}>停止まで</Text>
      </View>
      {rows.map((row) => {
        const avg = row.stopSec.length ? Math.round(row.stopSec.reduce((a, b) => a + b, 0) / row.stopSec.length) : null;
        return (
          <View key={`${row.target}-${row.g}`} style={styles.row}>
            <Text style={styles.cell}>
              {row.target}回・{row.g.toFixed(1)}g
            </Text>
            <Text style={styles.cellNum}>{row.trials}</Text>
            <Text style={[styles.cellNum, row.failures > 1 && styles.bad]}>{row.failures}</Text>
            <Text style={styles.cellNum}>{avg === null ? '—' : `${avg}秒`}</Text>
          </View>
        );
      })}
      <Text style={styles.note}>失敗＝できなかった＋止めなかった。停止までは、鳴ってから振り終えるまでの平均。</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  table: { marginTop: 8 },
  row: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e1e5ee' },
  cell: { flex: 2, color: '#15213b', fontSize: 13 },
  cellNum: { flex: 1, color: '#15213b', fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
  head: { color: '#8791a4', fontWeight: '600' },
  bad: { color: '#bd4254', fontWeight: '700' },
  empty: { marginTop: 8, color: '#8791a4', fontSize: 13 },
  note: { marginTop: 8, color: '#8791a4', fontSize: 12, lineHeight: 18 },
});
