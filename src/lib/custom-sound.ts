/**
 * 端末の「ファイル」から音声ファイルを選び、アプリの保存領域にコピーする。
 * （一時フォルダのままだと、OSに消されることがあるため）
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';

import type { CustomSound } from './work-alarm-storage';

/** 選ばれなかった（キャンセルした）ときは null を返す。 */
export async function pickCustomSound(): Promise<CustomSound | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  const ext = /\.[A-Za-z0-9]+$/.exec(asset.name)?.[0] ?? '.mp3';
  // 同じ名前だと再生側のキャッシュが残ることがあるので、毎回別の名前で保存する
  const dest = new File(Paths.document, `custom-alarm-${Date.now()}${ext}`);
  await new File(asset.uri).copy(dest);
  return { uri: dest.uri, name: asset.name };
}

/** 前に選んだファイルを消す（無ければ何もしない）。 */
export function deleteCustomSound(sound: CustomSound | null): void {
  if (!sound) return;
  try {
    const file = new File(sound.uri);
    if (file.exists) file.delete();
  } catch {
    // 消せなくても動作には影響しない
  }
}
