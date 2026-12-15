import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AudioQuality,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { Alert } from '../lib/alert';
import Button from './Button';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { withTimeLimit } from '../lib/agrivoice';
import { languageName, transcribeRecording, type LanguageCode, type LanguageSupport } from '../lib/language';

const MAX_SECONDS = 60;

// Small mono AAC: about 0.5 MB a minute, accepted by Groq Whisper, Lelapa and Google.
const VOICE_OPTIONS: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH },
  web: { mimeType: 'audio/webm', bitsPerSecond: 64000 },
};

/**
 * "Speak instead of typing": records up to a minute, turns it into text in the farmer's language and hands
 * it to `onText`. If sending fails, the recording is kept so the farmer can send it again without repeating it.
 * When voice typing is not set up for the language, points to the keyboard microphone.
 */
export default function VoiceInput({
  language,
  support,
  onText,
  disabled = false,
}: {
  language: LanguageCode;
  support: LanguageSupport[] | null;
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [unsent, setUnsent] = useState<string | null>(null); // recording that could not be sent
  const stopping = useRef(false);

  const available = support?.find((s) => s.code === language)?.voice ?? true; // unknown: let the server decide
  const seconds = Math.floor((recorderState.durationMillis ?? 0) / 1000);

  const start = async () => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Microphone needed', 'Allow microphone access so you can speak your description.');
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      stopping.current = false;
      setUnsent(null);
      setPhase('recording');
    } catch (e: any) {
      Alert.alert('Could not start recording', e?.message || 'Please try again.');
    }
  };

  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    setPhase('transcribing');
    // The file is complete as soon as the recorder stops, so a late or missing reply must not block sending it.
    await withTimeLimit(recorder.stop(), 5_000, 'no reply from the recorder').catch((e) =>
      console.warn('Voice typing: stop:', e?.message),
    );
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    await send(recorder.uri);
  };

  const send = async (uri: string | null) => {
    setPhase('transcribing');
    const startedAt = Date.now();
    try {
      if (!uri) throw new Error('The recording was not saved. Please try again.');
      const text = await transcribeRecording(uri, language);
      setUnsent(null);
      onText(text);
    } catch (e: any) {
      console.warn(`Voice typing: sending failed after ${Date.now() - startedAt} ms:`, e?.message);
      setUnsent(uri);
      Alert.alert('Voice typing', e?.message || 'Could not turn your recording into text. Please try again, or type it.');
    } finally {
      setPhase('idle');
    }
  };

  useEffect(() => {
    if (phase === 'recording' && seconds >= MAX_SECONDS) void stop();
    // stop() only reads refs and stable values; re-running on its identity is not needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, seconds]);

  if (!available) {
    return (
      <View style={styles.hintRow}>
        <Ionicons name="mic-off-outline" size={16} color={colors.textTertiary} />
        <Text style={styles.hint}>
          Voice typing in {languageName(language)} is not set up yet. Tap the microphone on your keyboard to speak
          instead.
        </Text>
      </View>
    );
  }

  if (phase === 'recording') {
    return (
      <TouchableOpacity style={styles.recording} onPress={stop} accessibilityLabel="Stop recording">
        <View style={styles.dot} />
        <Text style={styles.recordingText}>
          Listening… {seconds}s / {MAX_SECONDS}s · Tap to finish
        </Text>
      </TouchableOpacity>
    );
  }

  const speak = (
    <Button
      variant="tint"
      icon="mic"
      label={
        phase === 'transcribing'
          ? 'Writing down what you said…'
          : `${unsent ? 'Speak Again' : 'Speak Instead'} (${languageName(language)})`
      }
      onPress={start}
      loading={phase === 'transcribing'}
      disabled={disabled}
      style={styles.spaced}
      accessibilityLabel={`Speak in ${languageName(language)}`}
    />
  );
  if (!unsent || phase === 'transcribing') return speak;

  return (
    <View>
      <Button
        label="Send My Recording Again"
        icon="refresh"
        onPress={() => send(unsent)}
        disabled={disabled}
        style={styles.spaced}
      />
      {speak}
    </View>
  );
}

const styles = StyleSheet.create({
  spaced: { marginTop: spacing.sm },
  recording: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.errorBg, borderRadius: borderRadius.md,
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg, marginTop: spacing.sm,
  },
  recordingText: { fontSize: fontSize.md, fontWeight: '600', color: colors.error },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.error },
  hintRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.sm },
  hint: { flex: 1, fontSize: fontSize.xs, color: colors.textTertiary, lineHeight: 16 },
});
