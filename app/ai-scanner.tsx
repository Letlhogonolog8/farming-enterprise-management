import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import MaizeScanner from '../components/MaizeScanner';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';
import { invokeAiFunction } from '../lib/agrivoice';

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
}

export default function AIScannerPage() {
  const [state] = useAppStore();
  const [mode, setMode] = useState<'maize' | 'livestock'>('maize');
  const scrollRef = useRef<ScrollView>(null);
  const [animalType, setAnimalType] = useState('');
  const [description, setDescription] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const loadHistory = async () => {
    const { data } = await supabase.from('disease_scans').select('*').order('created_at', { ascending: false }).limit(10);
    setHistory(data || []);
  };

  useEffect(() => { loadHistory(); }, []);

  const runScan = async () => {
    if (!description.trim()) {
      Alert.alert('Required', 'Please describe the symptoms or condition');
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const { analysis } = await invokeAiFunction<{ analysis: ScanResult }>('ai-disease-scan', { animalType, description, symptoms });
      setResult(analysis);

      const { error } = await supabase.from('disease_scans').insert({
        farm_id: state.currentFarm?.id,
        scan_type: animalType || 'general',
        diagnosis: analysis.diagnosis,
        severity: analysis.severity,
        recommendations: JSON.stringify(analysis.firstSteps),
        status: 'completed',
      });
      if (error) console.warn('Could not save scan history', error.message);
      loadHistory();
    } catch (e: any) {
      Alert.alert('Analysis Failed', e?.message || 'Failed to run scan');
    } finally {
      setLoading(false);
    }
  };

  const animalTypes = [
    { key: 'cattle', label: 'Cattle', icon: 'ellipse-outline' as const },
    { key: 'poultry', label: 'Poultry', icon: 'egg-outline' as const },
    { key: 'sheep', label: 'Sheep', icon: 'ellipse-outline' as const },
    { key: 'goat', label: 'Goat', icon: 'ellipse-outline' as const },
    { key: 'pig', label: 'Pig', icon: 'ellipse-outline' as const },
  ];

  return (
    <AppLayout title="AI Disease Scan" subtitle="AI-Powered Diagnostics">
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
      >
        {/* Mode switch */}
        <View style={styles.modeSwitch}>
          {([
            { key: 'maize', label: 'Maize crop', icon: 'leaf-outline' },
            { key: 'livestock', label: 'Livestock', icon: 'paw-outline' },
          ] as const).map(m => (
            <TouchableOpacity
              key={m.key}
              style={[styles.modeBtn, mode === m.key && styles.modeBtnActive]}
              onPress={() => setMode(m.key)}
            >
              <Ionicons name={m.icon} size={16} color={mode === m.key ? '#fff' : colors.textSecondary} />
              <Text style={[styles.modeText, mode === m.key && styles.modeTextActive]}>{m.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {mode === 'maize' ? (
          <MaizeScanner onShowReport={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} />
        ) : (
        <>
        {/* Scanner Card */}
        <View style={styles.scanCard}>
          <View style={styles.scanHeader}>
            <View style={styles.scanIcon}>
              <Ionicons name="scan" size={24} color="#fff" />
            </View>
            <View>
              <Text style={styles.scanTitle}>Disease Analysis Engine</Text>
              <Text style={styles.scanSubtitle}>Describe the signs for an AI suggestion. A vet confirms it.</Text>
            </View>
          </View>

          {/* Animal Type Selection */}
          <Text style={styles.fieldLabel}>Animal Type</Text>
          <View style={styles.typeGrid}>
            {animalTypes.map(t => (
              <TouchableOpacity
                key={t.key}
                style={[styles.typeChip, animalType === t.key && styles.typeChipActive]}
                onPress={() => setAnimalType(t.key)}
              >
                <Ionicons name={t.icon} size={16} color={animalType === t.key ? '#fff' : colors.textSecondary} />
                <Text style={[styles.typeText, animalType === t.key && styles.typeTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Description */}
          <Text style={styles.fieldLabel}>Describe the Condition *</Text>
          <TextInput
            style={styles.textArea}
            placeholder="e.g., Cow showing signs of lethargy, reduced appetite, nasal discharge for 3 days..."
            placeholderTextColor={colors.textTertiary}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />

          {/* Additional Symptoms */}
          <Text style={styles.fieldLabel}>Additional Symptoms</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., fever, coughing, swelling, diarrhea"
            placeholderTextColor={colors.textTertiary}
            value={symptoms}
            onChangeText={setSymptoms}
          />

          {/* Scan Button */}
          <TouchableOpacity
            style={[styles.scanBtn, loading && styles.scanBtnDisabled]}
            onPress={runScan}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="flash" size={20} color="#fff" />
            )}
            <Text style={styles.scanBtnText}>{loading ? 'Analyzing...' : 'Run AI Analysis'}</Text>
          </TouchableOpacity>
        </View>

        {/* Results */}
        {result && (
          <View style={styles.resultCard}>
            <View style={styles.resultHeader}>
              <Ionicons name="checkmark-circle" size={24} color={colors.success} />
              <Text style={styles.resultTitle}>Analysis Complete</Text>
            </View>

            {result.reportToStateVet && (
              <View style={styles.stateVetBox}>
                <Ionicons name="warning" size={20} color={colors.error} />
                <Text style={styles.stateVetText}>
                  This could be a controlled disease. By law it must be reported to the state veterinarian. Keep the
                  animals apart and do not move or sell any until a veterinarian has checked them.
                </Text>
              </View>
            )}

            {/* Possible condition */}
            <View style={styles.diagnosisBox}>
              <Text style={styles.diagnosisLabel}>Possible condition</Text>
              <Text style={styles.diagnosisValue}>{result.diagnosis}</Text>
              <View style={styles.diagnosisMeta}>
                <Text style={styles.confidenceText}>
                  {result.vetRecommended ? 'AI suggestion. Ask a veterinarian to confirm.' : 'AI suggestion, not a diagnosis.'}
                </Text>
                <StatusBadge status={result.severity} size="md" />
              </View>
            </View>

            {/* Description */}
            {result.description && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Description</Text>
                <Text style={styles.sectionText}>{result.description}</Text>
              </View>
            )}

            {/* Urgency */}
            <View style={styles.urgencyBox}>
              <Ionicons name="time" size={18} color={colors.warning} />
              <View>
                <Text style={styles.urgencyLabel}>Urgency: {result.urgency}</Text>
              </View>
              {result.quarantineRequired && (
                <View style={styles.quarantineBadge}>
                  <Ionicons name="shield" size={14} color={colors.error} />
                  <Text style={styles.quarantineText}>Quarantine</Text>
                </View>
              )}
            </View>

            {/* Causes */}
            {result.causes?.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Possible Causes</Text>
                {result.causes.map((c, i) => (
                  <View key={i} style={styles.listItem}>
                    <View style={styles.bullet} />
                    <Text style={styles.listText}>{c}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* First steps */}
            {result.firstSteps?.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>What to do now</Text>
                {result.firstSteps.map((t, i) => (
                  <View key={i} style={styles.treatmentItem}>
                    <View style={styles.treatmentNum}>
                      <Text style={styles.treatmentNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.listText}>{t}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Prevention */}
            {result.prevention?.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Prevention Measures</Text>
                {result.prevention.map((p, i) => (
                  <View key={i} style={styles.listItem}>
                    <Ionicons name="shield-checkmark" size={14} color={colors.success} />
                    <Text style={styles.listText}>{p}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Scan History */}
        {history.length > 0 && (
          <View style={styles.historyCard}>
            <Text style={styles.historyTitle}>Recent Scans</Text>
            {history.map((scan, i) => (
              <View key={scan.id || i} style={styles.historyItem}>
                <View style={styles.historyLeft}>
                  <View style={[styles.historyIcon, { backgroundColor: scan.severity === 'high' || scan.severity === 'critical' ? colors.errorBg : colors.successBg }]}>
                    <Ionicons name="scan" size={16} color={scan.severity === 'high' || scan.severity === 'critical' ? colors.error : colors.success} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyDiagnosis}>{scan.diagnosis || 'Unknown'}</Text>
                    <Text style={styles.historyMeta}>{scan.scan_type} | {new Date(scan.created_at).toLocaleDateString()}</Text>
                  </View>
                </View>
                <StatusBadge status={scan.severity || 'info'} />
              </View>
            ))}
          </View>
        )}
        </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  modeSwitch: {
    flexDirection: 'row', backgroundColor: colors.surface, borderRadius: borderRadius.full, padding: 4,
    marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start',
  },
  modeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: borderRadius.full,
  },
  modeBtnActive: { backgroundColor: colors.primary },
  modeText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textSecondary },
  modeTextActive: { color: '#fff' },
  scanCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  scanHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl },
  scanIcon: { width: 48, height: 48, borderRadius: borderRadius.lg, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  scanTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  scanSubtitle: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
  fieldLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.sm, marginTop: spacing.lg },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  typeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
  },
  typeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  typeTextActive: { color: '#fff' },
  textArea: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    padding: spacing.md, fontSize: fontSize.md, color: colors.text, backgroundColor: colors.bg,
    height: 100, textAlignVertical: 'top',
  },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: fontSize.md, color: colors.text, backgroundColor: colors.bg,
  },
  scanBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.lg, marginTop: spacing.xl,
  },
  scanBtnDisabled: { opacity: 0.7 },
  scanBtnText: { fontSize: fontSize.lg, fontWeight: '700', color: '#fff' },
  resultCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.xl,
    marginBottom: spacing.lg, ...shadows.md, borderWidth: 1, borderColor: colors.primaryLight, borderLeftWidth: 4,
  },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg },
  resultTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.success },
  diagnosisBox: {
    backgroundColor: colors.bg, borderRadius: borderRadius.md, padding: spacing.lg, marginBottom: spacing.lg,
  },
  diagnosisLabel: { fontSize: fontSize.xs, color: colors.textTertiary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  diagnosisValue: { fontSize: fontSize.xxl, fontWeight: '800', color: colors.text, marginVertical: spacing.sm },
  diagnosisMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  confidenceText: { flex: 1, fontSize: fontSize.xs, color: colors.textSecondary, fontWeight: '600' },
  stateVetBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.errorBg, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.lg,
  },
  stateVetText: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.error, lineHeight: 20 },
  urgencyBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.warningBg, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.lg,
  },
  urgencyLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  quarantineBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto',
    backgroundColor: colors.errorBg, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: borderRadius.full,
  },
  quarantineText: { fontSize: fontSize.xs, fontWeight: '600', color: colors.error },
  section: { marginBottom: spacing.lg },
  sectionLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  sectionText: { fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 20 },
  listItem: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: 6 },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, marginTop: 6 },
  listText: { flex: 1, fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 20 },
  treatmentItem: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginBottom: spacing.sm },
  treatmentNum: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primaryBg, alignItems: 'center', justifyContent: 'center',
  },
  treatmentNumText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
  historyCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.xl,
    ...shadows.sm, borderWidth: 1, borderColor: colors.borderLight,
  },
  historyTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.lg },
  historyItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  historyLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  historyIcon: { width: 36, height: 36, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  historyDiagnosis: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  historyMeta: { fontSize: fontSize.xs, color: colors.textTertiary },
});
