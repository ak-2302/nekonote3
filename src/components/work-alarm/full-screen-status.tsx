import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { getFullScreenPermission, openFullScreenSettings } from '@/lib/work-alarm';

/**
 * Androidで、鳴ったときに画面を切り替えられる（全画面表示できる）かを表示する。
 * 親の画面は1秒ごとに描き直されるので、設定画面から戻るとすぐ反映される。
 */
export function FullScreenStatus() {
  if (Platform.OS !== 'android') return null;
  const permission = getFullScreenPermission();

  if (!permission) {
    return (
      <View style={styles.box}>
        <Text style={styles.text}>
          Expo Goでは、鳴ったときに画面を切り替える機能（全画面表示）は使えません。通知をタップしてください。apkで入れると使えます。
        </Text>
      </View>
    );
  }

  if (permission.fullScreen && permission.exact) {
    return (
      <View style={[styles.box, styles.ok]}>
        <Text style={styles.text}>鳴ったとき、画面が消えている・ロック中なら、この画面に切り替わります。</Text>
      </View>
    );
  }

  return (
    <View style={[styles.box, styles.warn]}>
      <Text style={styles.text}>
        {!permission.fullScreen
          ? '全画面表示が許可されていないため、鳴ったときに画面が切り替わりません。'
          : '「アラームとリマインダー」が許可されていないため、鳴る時刻がずれることがあります。'}
      </Text>
      {!permission.fullScreen ? (
        <Pressable accessibilityRole="button" onPress={openFullScreenSettings}>
          <Text style={styles.link}>設定を開いて許可する</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 16, padding: 12, borderRadius: 12, backgroundColor: '#eef1f8' },
  ok: { backgroundColor: '#e7f5ee' },
  warn: { backgroundColor: '#fdf0e6' },
  text: { color: '#49546c', fontSize: 13, lineHeight: 19 },
  link: { marginTop: 8, color: '#526bd3', fontSize: 14, fontWeight: '700' },
});
