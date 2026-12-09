import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { resolveSound, SOUND_PRESETS, type SoundId } from '@/lib/alarm-sounds';
import { pickCustomSound } from '@/lib/custom-sound';
import type { CustomSound } from '@/lib/work-alarm-storage';

type Props = {
  soundId: SoundId;
  customSound: CustomSound | null;
  onChange: (soundId: SoundId, customSound: CustomSound | null) => void;
};

/** アラーム音を選ぶ。用意した音のほか、端末の「ファイル」から音声ファイルを選べる。 */
export function SoundPicker({ soundId, customSound, onChange }: Props) {
  const [previewing, setPreviewing] = useState(false);

  const pickFile = async () => {
    try {
      const picked = await pickCustomSound();
      if (picked) onChange('custom', picked);
    } catch (error) {
      Alert.alert('ファイルを読み込めませんでした', error instanceof Error ? error.message : 'もう一度お試しください。');
    }
  };

  return (
    <View>
      <View style={styles.chips}>
        {SOUND_PRESETS.map((preset) => (
          <Chip key={preset.id} label={preset.label} selected={soundId === preset.id} onPress={() => onChange(preset.id, customSound)} />
        ))}
        {customSound ? (
          <Chip label={customSound.name} selected={soundId === 'custom'} onPress={() => onChange('custom', customSound)} />
        ) : null}
      </View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => void pickFile()}>
          <Text style={styles.link}>ファイルから選ぶ…</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setPreviewing((p) => !p)}>
          <Text style={styles.link}>{previewing ? '試聴を止める' : '試聴する'}</Text>
        </Pressable>
      </View>
      {previewing ? <Preview key={`${soundId}-${customSound?.uri ?? ''}`} soundId={soundId} customSound={customSound} /> : null}
      <Text style={styles.note}>ビートの数字はテンポ（1分あたりの拍数）です。拍に合わせて振ると、リズムを取りながら止められます。</Text>
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text numberOfLines={1} style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

function startLooping(player: AudioPlayer) {
  player.loop = true;
  player.play();
}

function stopPlaying(player: AudioPlayer) {
  try {
    player.pause();
  } catch {
    // すでに解放されている場合は無視する
  }
}

/** 表示している間だけ、選んだ音をループ再生する。 */
function Preview({ soundId, customSound }: { soundId: SoundId; customSound: CustomSound | null }) {
  const player = useAudioPlayer(resolveSound({ soundId, customSound }));
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true });
    startLooping(player);
    return () => stopPlaying(player);
  }, [player]);
  return null;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { maxWidth: '100%', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#f0f2f8' },
  chipSelected: { backgroundColor: '#526bd3' },
  chipText: { color: '#49546c', fontSize: 14, fontWeight: '600' },
  chipTextSelected: { color: '#ffffff' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  link: { color: '#526bd3', fontSize: 14, fontWeight: '600' },
  note: { marginTop: 8, color: '#8791a4', fontSize: 12, lineHeight: 18 },
});
