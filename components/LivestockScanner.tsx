import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from '../lib/alert';
import Button from './Button';
import Card from './Card';
import EmptyState from './EmptyState';
import FilterChips from './FilterChips';
import KPICard from './KPICard';
import ReadAloud from './ReadAloud';
import StatusBadge from './StatusBadge';
import VoiceInput from './VoiceInput';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';
import { invokeAiFunction, timeAgo } from '../lib/agrivoice';
import { languageName, type LanguageCode, type LanguageSupport } from '../lib/language';

/** Matches the ai-disease-scan edge function's output. No confidence score: a model's own number is not measured accuracy. */
interface ScanResult {
  diagnosis: string;
  severity: string;
  description: string;
  causes: string[];
  firstSteps: string[];
  prevention: string[];
  urgency: string;
  quarantineRequired: boolean;
  vetRecommended: boolean;
  reportToStateVet: boolean;
  /** Farmer-facing text in the farmer's language; the condition name stays in English. */
  translation?: {
    language: string;
    by: 'google' | 'ai';
    description: string;
    causes: string[];
    firstSteps: string[];
    prevention: string[];
    urgency: string;
  };
}

interface SavedScan {
  id: string;
  scan_type: string | null;
  diagnosis: string | null;
  severity: string | null;
  created_at: string;
}

const animalTypes = [
  { key: 'cattle', label: 'Cattle' },
  { key: 'sheep', label: 'Sheep' },
  { key: 'goat', label: 'Goats' },
  { key: 'pig', label: 'Pigs' },
  { key: 'poultry', label: 'Poultry' },
] as const;
type AnimalType = (typeof animalTypes)[number]['key'];

const isSerious = (severity: string | null) => severity === 'high' || severity === 'critical';

async function loadScans() {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const count = () => supabase.from('disease_scans').select('id', { count: 'exact', head: true });
  const [latest, total, serious, month] = await Promise.all([
    supabase
      .from('disease_scans')
      .select('id, scan_type, diagnosis, severity, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
    count(),
    count().in('severity', ['high', 'critical']),
    count().gte('created_at', monthStart.toISOString()),
  ]);
  const error = latest.error ?? total.error ?? serious.error ?? month.error;
  if (error) throw new Error(error.message || 'Could not load your livestock checks.');
  return {
    latest: (latest.data ?? []) as SavedScan[],
    total: total.count ?? 0,
    serious: serious.count ?? 0,
    month: month.count ?? 0,
  };
}

/** AgriVoice livestock flow: describe (or speak) the signs -> AI possible condition and first steps. */
export default function LivestockScanner({ toolbar, onShowResult, language, support }: {
  /** Page controls shown between the figures and the cards, where other pages have their filters. */
  toolbar: React.ReactNode;
  /** Called with the position of the result inside this component. */
  onShowResult?: (y: number) => void;
  /** The farmer's language for answers and voice typing. */
  language: LanguageCode;
  support: LanguageSupport[] | null;
}) {
  const [state] = useAppStore();
  const [animalType, setAnimalType] = useState<AnimalType | null>(null);
  const [description, setDescription] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [scans, setScans] = useState<Awaited<ReturnType<typeof loadScans>> | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const resultY = useRef(0);

  const refresh = useCallback(async () => {
    try {
      setScans(await loadScans());
      setListError(null);
    } catch (e: any) {
      setListError(e.message);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const runScan = async () => {
    if (!description.trim()) {
      Alert.alert('Describe the problem', 'Type or speak what you see before running the check.');
      return;
    }
    setLoading(true);
    setResult(null);
    setNotice(null);
    try {
      const { analysis, notice: languageNotice } = await invokeAiFunction<{ analysis: ScanResult; notice?: string | null }>(
        'ai-disease-scan',
        { animalType: animalType ?? '', description, symptoms, language },
      );
      setResult(analysis);
      setNotice(languageNotice ?? null);
      onShowResult?.(resultY.current);

      const { error } = await supabase.from('disease_scans').insert({
        farm_id: state.currentFarm?.id,
        scan_type: animalType ?? 'general',
        diagnosis: analysis.diagnosis,
        severity: analysis.severity,
        recommendations: JSON.stringify(analysis.firstSteps),
        status: 'completed',
      });
      if (error) console.warn('Could not save scan history', error.message);
      refresh();
    } catch (e: any) {
      Alert.alert('The check failed', e?.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      <View style={styles.kpiRow}>
        <KPICard title="Animal Checks" value={scans?.total ?? '–'} icon="paw-outline" iconColor="#059669" iconBg="#ecfdf5" />
        <KPICard title="High or Critical" value={scans?.serious ?? '–'} icon="alert-circle-outline" iconColor="#ef4444" iconBg="#fef2f2" />
      </View>
      <View style={styles.kpiRow}>
        <KPICard title="This Month" value={scans?.month ?? '–'} icon="calendar-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
        <KPICard
          title="Last Check"
          value={scans?.latest[0] ? timeAgo(scans.latest[0].created_at) : '–'}
          icon="time-outline"
          iconColor="#f59e0b"
          iconBg="#fffbeb"
        />
      </View>

      {toolbar}

      <View onLayout={(e) => { resultY.current = e.nativeEvent.layout.y; }}>
        {result && <ScanResultCard result={result} notice={notice} language={language} onClose={() => setResult(null)} />}
      </View>

      <Card title="New Livestock Check" subtitle="Describe the signs for an AI suggestion. A vet confirms it.">
        <Text style={[styles.fieldLabel, styles.firstLabel]}>Animal Type</Text>
        <FilterChips options={animalTypes} value={animalType} onChange={(key) => setAnimalType(animalType === key ? null : key)} />

        <Text style={styles.fieldLabel}>
          What do you see?<Text style={styles.required}> *</Text>
        </Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="e.g. The cow is weak, eats little and has had a runny nose for 3 days"
          placeholderTextColor={colors.textTertiary}
          value={description}
          onChangeText={setDescription}
          multiline
          textAlignVertical="top"
        />
        <VoiceInput
          language={language}
          support={support}
          onText={(text) => setDescription((d) => (d.trim() ? `${d.trim()} ${text}` : text))}
          disabled={loading}
        />

        <Text style={styles.fieldLabel}>Other Signs</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. fever, coughing, swelling, diarrhoea"
          placeholderTextColor={colors.textTertiary}
          value={symptoms}
          onChangeText={setSymptoms}
        />

        <Button
          label={loading ? 'Checking your animal…' : 'Check My Animal'}
          icon="medkit"
          onPress={runScan}
          loading={loading}
          style={styles.submitBtn}
        />
      </Card>

      <Card
        title={`My Livestock Checks (${scans?.total ?? 0})`}
        action={{ label: 'Refresh', icon: 'refresh', onPress: refresh }}
      >
        {listError ? (
          <EmptyState icon="alert-circle-outline" color={colors.error} text={listError} />
        ) : !scans || scans.latest.length === 0 ? (
          <EmptyState text="No checks yet. Your checks will appear here." />
        ) : (
          <>
            {scans.latest.map((scan) => (
              <View key={scan.id} style={styles.historyItem}>
                <View style={[styles.historyIcon, isSerious(scan.severity) && styles.historyIconSerious]}>
                  <Ionicons name="paw" size={18} color={isSerious(scan.severity) ? colors.error : colors.primary} />
                </View>
                <View style={styles.historyText}>
                  <Text style={styles.historyTitle} numberOfLines={2}>{scan.diagnosis || 'Unknown'}</Text>
                  <Text style={styles.historyMeta}>
                    {animalTypes.find((a) => a.key === scan.scan_type)?.label ?? 'Animal not given'} · {timeAgo(scan.created_at)}
                  </Text>
                </View>
                <View><StatusBadge status={scan.severity || 'info'} /></View>
              </View>
            ))}
            {scans.total > scans.latest.length && (
              <Text style={styles.listNote}>Showing your latest {scans.latest.length} checks.</Text>
            )}
          </>
        )}
      </Card>
    </View>
  );
}

function ScanResultCard({ result, notice, language, onClose }: {
  result: ScanResult;
  notice: string | null;
  language: LanguageCode;
  onClose: () => void;
}) {
  const [showEnglish, setShowEnglish] = useState(false);
  const hasTranslation = language !== 'en' && result.translation?.language === language;
  const t = hasTranslation && !showEnglish ? result.translation! : null;
  const shown = t ?? result;
  const spoken = [result.diagnosis, shown.description, shown.urgency, ...shown.firstSteps].filter(Boolean).join('. ');

  return (
    <Card
      title="Your Livestock Check"
      subtitle={result.vetRecommended ? 'AI suggestion. Ask a veterinarian to confirm.' : 'AI suggestion, not a diagnosis.'}
      right={
        <>
          <View><StatusBadge status={result.severity} size="md" /></View>
          <TouchableOpacity onPress={onClose} accessibilityLabel="Close result" style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </>
      }
    >
      {result.reportToStateVet && (
        <View style={[styles.notice, styles.noticeError]}>
          <Ionicons name="warning" size={20} color={colors.error} />
          <Text style={styles.stateVetText}>
            This could be a controlled disease. By law it must be reported to the state veterinarian. Keep the animals
            apart and do not move or sell any until a veterinarian has checked them.
          </Text>
        </View>
      )}

      <Text style={styles.label}>Possible condition</Text>
      <Text style={styles.diagnosis}>{result.diagnosis}</Text>

      <View style={styles.langBar}>
        <ReadAloud text={spoken} language={t ? t.language : 'en'} />
        {hasTranslation && (
          <TouchableOpacity onPress={() => setShowEnglish((v) => !v)} style={styles.langLink}>
            <Ionicons name="swap-horizontal" size={14} color={colors.primary} />
            <Text style={styles.langLinkText}>{showEnglish ? `Show in ${languageName(language)}` : 'Show in English'}</Text>
          </TouchableOpacity>
        )}
      </View>
      {!!notice && <Text style={styles.langNote}>{notice}</Text>}
      {!!t && (
        <Text style={styles.langNote}>
          {t.by === 'google' ? 'Translated by Google Translate.' : 'Translated by AI. It may have mistakes.'}
        </Text>
      )}

      {!!shown.description && <Text style={styles.body}>{shown.description}</Text>}

      <View style={[styles.notice, styles.noticeWarn, styles.urgency]}>
        <Ionicons name="time-outline" size={18} color={colors.warning} />
        <Text style={styles.urgencyText}>{shown.urgency}</Text>
        {result.quarantineRequired && (
          <View style={styles.quarantine}>
            <Ionicons name="shield-outline" size={14} color={colors.error} />
            <Text style={styles.quarantineText}>Quarantine</Text>
          </View>
        )}
      </View>

      {shown.firstSteps?.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>What to do now</Text>
          {shown.firstSteps.map((step, i) => (
            <View key={step} style={styles.listItem}>
              <Text style={styles.stepNum}>{i + 1}.</Text>
              <Text style={styles.listText}>{step}</Text>
            </View>
          ))}
        </>
      )}

      {shown.causes?.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Possible causes</Text>
          {shown.causes.map((cause) => (
            <View key={cause} style={styles.listItem}>
              <Ionicons name="help-circle-outline" size={16} color={colors.primary} />
              <Text style={styles.listText}>{cause}</Text>
            </View>
          ))}
        </>
      )}

      {shown.prevention?.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>How to prevent it</Text>
          {shown.prevention.map((item) => (
            <View key={item} style={styles.listItem}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
              <Text style={styles.listText}>{item}</Text>
            </View>
          ))}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  closeBtn: { padding: 4 },
  fieldLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  firstLabel: { marginTop: 0 },
  required: { color: colors.error },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: spacing.md,
    fontSize: fontSize.md, color: colors.text, backgroundColor: colors.bg,
  },
  textArea: { height: 100 },
  submitBtn: { marginTop: spacing.lg },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textSecondary },
  diagnosis: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text, marginTop: 2, marginBottom: spacing.md },
  langBar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.sm },
  langLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  langLinkText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  langNote: { fontSize: fontSize.xs, color: colors.textTertiary, marginBottom: spacing.sm, lineHeight: 15 },
  body: { fontSize: fontSize.md, color: colors.text, lineHeight: 21 },
  notice: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.md,
  },
  noticeError: { backgroundColor: colors.errorBg },
  noticeWarn: { backgroundColor: colors.warningBg },
  stateVetText: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.error, lineHeight: 20 },
  urgency: { alignItems: 'center', marginTop: spacing.md, marginBottom: 0 },
  urgencyText: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.text, lineHeight: 19 },
  quarantine: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.errorBg,
    paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: borderRadius.full,
  },
  quarantineText: { fontSize: fontSize.xs, fontWeight: '600', color: colors.error },
  sectionTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  listItem: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: 6 },
  listText: { flex: 1, fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 19 },
  stepNum: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary, width: 16 },
  historyItem: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  historyIcon: {
    width: 36, height: 36, borderRadius: borderRadius.md, backgroundColor: colors.primaryBg,
    alignItems: 'center', justifyContent: 'center',
  },
  historyIconSerious: { backgroundColor: colors.errorBg },
  historyText: { flex: 1 },
  historyTitle: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  historyMeta: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 1 },
  listNote: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: spacing.md, textAlign: 'center' },
});
