/**
 * アラーム音の一覧と、設定から再生する音を決める処理。
 * ビートの音は、振るリズムを取りやすいように一定のテンポで作ってある（4拍目ごとに高い音）。
 */
import type { AudioSource } from 'expo-audio';

import type { MissionSettings } from './work-alarm-storage';

export const SOUND_PRESETS = [
  { id: 'beep', label: '電子音', source: require('@/assets/sounds/work-alarm.wav') },
  { id: 'beat-100', label: 'ビート 100', source: require('@/assets/sounds/beat-100.wav') },
  { id: 'beat-120', label: 'ビート 120', source: require('@/assets/sounds/beat-120.wav') },
  { id: 'beat-140', label: 'ビート 140', source: require('@/assets/sounds/beat-140.wav') },
] as const;

export type PresetSoundId = (typeof SOUND_PRESETS)[number]['id'];
/** custom：アプリ内で選んだ音声ファイル */
export type SoundId = PresetSoundId | 'custom';

export function soundLabel(settings: Pick<MissionSettings, 'soundId' | 'customSound'>): string {
  if (settings.soundId === 'custom') return settings.customSound?.name ?? '選んだファイル';
  return SOUND_PRESETS.find((p) => p.id === settings.soundId)?.label ?? '電子音';
}

/** 再生する音。選んだファイルが無い場合は電子音にする。 */
export function resolveSound(settings: Pick<MissionSettings, 'soundId' | 'customSound'>): AudioSource {
  if (settings.soundId === 'custom' && settings.customSound) return { uri: settings.customSound.uri };
  return (SOUND_PRESETS.find((p) => p.id === settings.soundId) ?? SOUND_PRESETS[0]).source;
}
