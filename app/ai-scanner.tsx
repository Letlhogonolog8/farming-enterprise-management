import React, { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AppLayout from '../components/AppLayout';
import Card from '../components/Card';
import FilterChips from '../components/FilterChips';
import LanguagePicker from '../components/LanguagePicker';
import LivestockScanner from '../components/LivestockScanner';
import MaizeScanner from '../components/MaizeScanner';
import { spacing } from '../lib/theme';
import { useLanguage, useLanguageSupport } from '../lib/language';

const modes = [
  { key: 'maize', label: 'Maize', icon: 'leaf-outline' },
  { key: 'livestock', label: 'Livestock', icon: 'paw-outline' },
] as const;

/** AgriVoice checks. The address says which one, so the menu and Dashboard can open either: ?mode=livestock, ?report=<id>. */
export default function AgriVoicePage() {
  const params = useLocalSearchParams<{ mode?: string; report?: string }>();
  const mode = params.mode === 'livestock' ? 'livestock' : 'maize';
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [language, setLanguage] = useLanguage();
  const support = useLanguageSupport();

  const scrollToAnswer = useCallback((y: number) => scrollRef.current?.scrollTo({ y, animated: true }), []);

  const toolbar = (
    <View>
      <FilterChips options={modes} value={mode} onChange={(key) => router.setParams({ mode: key })} style={styles.modes} />
      <Card>
        <LanguagePicker language={language} onChange={setLanguage} support={support} />
      </Card>
    </View>
  );

  return (
    <AppLayout title="AgriVoice" subtitle="Maize & Livestock Checks">
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {mode === 'maize' ? (
          <MaizeScanner
            toolbar={toolbar}
            openReportId={params.report}
            onShowReport={scrollToAnswer}
            language={language}
            support={support}
          />
        ) : (
          <LivestockScanner toolbar={toolbar} onShowResult={scrollToAnswer} language={language} support={support} />
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  modes: { marginTop: spacing.xs, marginBottom: spacing.lg },
});
