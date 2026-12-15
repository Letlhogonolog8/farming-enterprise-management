import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import StatusBadge from './StatusBadge';
import ReadAloud from './ReadAloud';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import type { CropAnalysis } from '../lib/agrivoice';
import { languageName } from '../lib/language';

const typeLabels: Record<string, string> = {
  pest: 'Pest', disease: 'Disease', nutrient: 'Nutrient', weather: 'Weather', unclear: 'Unclear',
};

/**
 * AI suggestions for a crop report. Always framed as possible causes, never a diagnosis,
 * and never with a confidence percentage (the model's own number is not measured accuracy).
 */
export default function CropAnalysisCard({
  analysis,
  compact = false,
  language,
  onTranslate,
  translating = false,
}: {
  analysis: CropAnalysis;
  compact?: boolean;
  /** The farmer's language. Leave out for officers, who read the English original. */
  language?: string;
  onTranslate?: () => void;
  translating?: boolean;
}) {
  const [showEnglish, setShowEnglish] = useState(false);
  const t = analysis.translation;
  const hasTranslation = !!t && !!language && language !== 'en' && t.language === language;
  const useT = hasTranslation && !showEnglish;
  const shownLanguage = useT ? t!.language : 'en';

  const summary = useT ? t!.summary : analysis.summary;
  const causes = analysis.possibleCauses.map((c, i) => ({
    ...c,
    whyItFits: useT ? t!.possibleCauses[i]?.whyItFits ?? c.whyItFits : c.whyItFits,
    howToConfirm: useT ? t!.possibleCauses[i]?.howToConfirm ?? c.howToConfirm : c.howToConfirm,
  }));
  const questions = useT ? t!.followUpQuestions : analysis.followUpQuestions;
  const steps = useT ? t!.nextSteps : analysis.nextSteps;
  const spoken = [summary, ...causes.map((c, i) => `${i + 1}. ${c.name}. ${c.whyItFits}`), ...steps].filter(Boolean).join(' ');

  return (
    <View>
      {!!language && (
        <View style={styles.langBar}>
          <ReadAloud text={spoken} language={shownLanguage} />
          {hasTranslation ? (
            <TouchableOpacity onPress={() => setShowEnglish((v) => !v)} style={styles.langLink}>
              <Ionicons name="swap-horizontal" size={14} color={colors.primary} />
              <Text style={styles.langLinkText}>{showEnglish ? `Show in ${languageName(language)}` : 'Show in English'}</Text>
            </TouchableOpacity>
          ) : language !== 'en' && onTranslate ? (
            <TouchableOpacity onPress={onTranslate} style={styles.langLink} disabled={translating}>
              {translating ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="language" size={14} color={colors.primary} />}
              <Text style={styles.langLinkText}>{translating ? 'Translating…' : `Translate to ${languageName(language)}`}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
      {useT && (
        <Text style={styles.translatedBy}>
          {t!.by === 'google' ? 'Translated by Google Translate.' : 'Translated by AI. It may have mistakes.'} Pest and disease
          names stay in English.
        </Text>
      )}

      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={16} color={colors.info} />
        <Text style={styles.disclaimerText}>
          Possible causes suggested by AI from the photos. This is not a confirmed diagnosis.
        </Text>
      </View>

      {analysis.cropCheck === 'not_maize' && (
        <Warning text="The photos may not show maize. Please check you photographed the right plants." />
      )}
      {analysis.photoQuality === 'poor' && (
        <Warning text="The photos are not clear. Retake them closer to the damage, in daylight." />
      )}

      {!!summary && <Text style={styles.summary}>{summary}</Text>}

      <View style={styles.urgencyRow}>
        <Text style={styles.label}>Urgency</Text>
        <StatusBadge status={analysis.urgency} size="md" />
      </View>

      <Text style={styles.sectionTitle}>Possible causes</Text>
      {causes.map((cause, i) => (
        <View key={cause.name} style={styles.cause}>
          <View style={styles.causeHeader}>
            <View style={styles.causeNum}><Text style={styles.causeNumText}>{i + 1}</Text></View>
            <Text style={styles.causeName}>{cause.name}</Text>
            <Text style={styles.causeType}>{typeLabels[cause.type] ?? cause.type}</Text>
          </View>
          {!!cause.whyItFits && <Text style={styles.body}>{cause.whyItFits}</Text>}
          {!!cause.howToConfirm && !compact && (
            <Text style={styles.body}>
              <Text style={styles.bodyStrong}>How to check: </Text>{cause.howToConfirm}
            </Text>
          )}
        </View>
      ))}

      {!compact && questions.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Look for these to help tell them apart</Text>
          {questions.map((q) => (
            <View key={q} style={styles.listItem}>
              <Ionicons name="help-circle-outline" size={16} color={colors.primary} />
              <Text style={styles.listText}>{q}</Text>
            </View>
          ))}
        </>
      )}

      {!compact && steps.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>What to do now</Text>
          {steps.map((step, i) => (
            <View key={step} style={styles.listItem}>
              <Text style={styles.stepNum}>{i + 1}.</Text>
              <Text style={styles.listText}>{step}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function Warning({ text }: { text: string }) {
  return (
    <View style={styles.warning}>
      <Ionicons name="warning-outline" size={16} color={colors.warning} />
      <Text style={styles.warningText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  langBar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.sm },
  langLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  langLinkText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  translatedBy: { fontSize: fontSize.xs, color: colors.textTertiary, marginBottom: spacing.sm, lineHeight: 15 },
  disclaimer: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: colors.infoBg, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md,
  },
  disclaimerText: { flex: 1, fontSize: fontSize.sm, color: colors.text, lineHeight: 18 },
  warning: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: colors.warningBg, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md,
  },
  warningText: { flex: 1, fontSize: fontSize.sm, color: colors.text, lineHeight: 18 },
  summary: { fontSize: fontSize.md, color: colors.text, lineHeight: 21, marginBottom: spacing.md },
  urgencyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textSecondary },
  sectionTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  cause: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    padding: spacing.md, marginBottom: spacing.sm, backgroundColor: colors.bg,
  },
  causeHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 },
  causeNum: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primaryBg,
    alignItems: 'center', justifyContent: 'center',
  },
  causeNumText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
  causeName: { flex: 1, fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  causeType: { fontSize: fontSize.xs, fontWeight: '600', color: colors.textTertiary, textTransform: 'uppercase' },
  body: { fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 19, marginTop: 2 },
  bodyStrong: { fontWeight: '700', color: colors.text },
  listItem: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginBottom: 6 },
  listText: { flex: 1, fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 19 },
  stepNum: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary, width: 16 },
});
