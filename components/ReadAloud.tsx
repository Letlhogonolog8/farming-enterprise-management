import React, { useEffect, useState } from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { LANGUAGES, languageName } from '../lib/language';

let voicesRequest: Promise<Speech.Voice[]> | null = null;
const voices = () => (voicesRequest ??= Speech.getAvailableVoicesAsync().catch(() => [] as Speech.Voice[]));

/** Whether the phone has a voice for the language; null while checking. An empty voice list means "unknown, try". */
function useHasVoice(language: string): boolean | null {
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    voices().then((list) => {
      if (!alive) return;
      setHas(list.length === 0 || list.some((v) => v.language.toLowerCase().replace('_', '-').startsWith(language)));
    });
    return () => {
      alive = false;
    };
  }, [language]);
  return has;
}

/**
 * Reads text out loud with the phone's own voices. Many phones have no Setswana or isiZulu voice;
 * then the button says so instead of reading the words with an English voice.
 */
export default function ReadAloud({ text, language }: { text: string; language: string }) {
  const [speaking, setSpeaking] = useState(false);
  const hasVoice = useHasVoice(language);

  useEffect(() => () => {
    void Speech.stop();
  }, []);

  if (hasVoice === false) {
    return (
      <Text style={styles.unavailable}>
        <Ionicons name="volume-mute-outline" size={14} color={colors.textTertiary} /> This phone has no{' '}
        {languageName(language)} voice for reading aloud.
      </Text>
    );
  }

  const toggle = async () => {
    if (speaking) {
      await Speech.stop();
      setSpeaking(false);
      return;
    }
    const speech = LANGUAGES.find((l) => l.code === language)?.speech ?? language;
    setSpeaking(true);
    Speech.speak(text.slice(0, Math.max(500, (Speech.maxSpeechInputLength || 4000) - 1)), {
      language: speech,
      rate: 0.9,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  return (
    <TouchableOpacity style={[styles.btn, speaking && styles.btnActive]} onPress={toggle} disabled={hasVoice === null || !text}>
      <Ionicons name={speaking ? 'stop' : 'volume-high'} size={16} color={speaking ? '#fff' : colors.primary} />
      <Text style={[styles.text, speaking && styles.textActive]}>{speaking ? 'Stop' : 'Read Aloud'}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: colors.primaryBg, borderRadius: borderRadius.md,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
  },
  btnActive: { backgroundColor: colors.primary },
  text: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  textActive: { color: '#fff' },
  unavailable: { fontSize: fontSize.xs, color: colors.textTertiary },
});
