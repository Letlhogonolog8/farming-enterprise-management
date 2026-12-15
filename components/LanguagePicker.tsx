import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import FilterChips from './FilterChips';
import { colors, spacing, fontSize } from '../lib/theme';
import { LANGUAGES, languageName, type LanguageCode, type LanguageSupport } from '../lib/language';

const options = LANGUAGES.map((l) => ({ key: l.code, label: l.name }));

/** The farmer's language for AI answers and voice typing, with a plain note on what works in it. */
export default function LanguagePicker({
  language,
  onChange,
  support,
}: {
  language: LanguageCode;
  onChange: (code: LanguageCode) => void;
  support: LanguageSupport[] | null;
}) {
  const s = support?.find((x) => x.code === language);
  let note: string | null = null;
  if (s && language !== 'en') {
    const name = languageName(language);
    if (!s.translation && !s.voice) note = `${name} is not set up yet: answers come in English and voice typing is off.`;
    else if (!s.translation) note = `Answers in ${name} are not set up yet, so they come in English. Voice typing works.`;
    else if (!s.voice) note = `Voice typing in ${name} is not set up yet. Answers are translated.`;
    else if (s.translation === 'ai') note = `Answers are translated by AI and may have mistakes.`;
  }

  return (
    <View>
      <Text style={styles.label}>Language for answers and speaking</Text>
      <FilterChips options={options} value={language} onChange={onChange} />
      {!!note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  note: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: spacing.sm, lineHeight: 16 },
});
