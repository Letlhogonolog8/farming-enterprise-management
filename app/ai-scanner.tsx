import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

interface ScanResult {
  diagnosis: string;
  confidence: number;
  severity: string;
  description: string;
  causes: string[];
  treatments: string[];
  prevention: string[];
  urgency: string;
  estimatedRecovery: string;
  quarantineRequired: boolean;
}

export default function AIScannerPage() {
  const [state] = useAppStore();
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
      const { data: { session } } = await supabase.auth.getSession();
      const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

      const response = await fetch(`${supabaseUrl}/functions/v1/ai-disease-scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey || '',
        },
        body: JSON.stringify({ animalType, description, symptoms }),
      });

      let data: any = {};
      try { data = await response.json(); } catch { /* empty body */ }

      if (!response.ok || !data?.success) {
        const errMsg: string = data?.error || '';
        if (errMsg.toLowerCase().includes('openai') || errMsg.toLowerCase().includes('api_key') || errMsg.toLowerCase().includes('not configured')) {
          Alert.alert(
            'AI Service Not Configured',
            'The AI diagnosis service requires an OpenAI API key. Please contact your administrator to set it up.'
          );
        } else if (response.status === 404 || response.status === 0) {
          Alert.alert(
            'Feature Not Deployed',
            'The AI scanner function has not been deployed yet. Run: npx supabase functions deploy ai-disease-scan'
          );
        } else {
          Alert.alert('Analysis Failed', errMsg || `Server error (${response.status}). Please try again.`);
        }
        return;
      }

      setResult(data.analysis);

      await supabase.from('disease_scans').insert({
        farm_id: state.currentFarm?.id,
        scan_type: animalType || 'general',
        diagnosis: data.analysis.diagnosis,
        confidence: data.analysis.confidence,
        severity: data.analysis.severity,
        recommendations: JSON.stringify(data.analysis.treatments),
        status: 'completed',
      });
      loadHistory();
    } catch (e: any) {
      const msg: string = e.message || '';
      if (msg.includes('Network request failed') || msg.includes('fetch')) {
        Alert.alert('Connection Error', 'Could not reach the AI service. Check your internet connection and try again.');
      } else {
        Alert.alert('Error', msg || 'Failed to run scan');
      }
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
    { key: 'crop', label: 'Crop', icon: 'leaf-outline' as const },
  ];

  return (
    <AppLayout title="AI Disease Scan" subtitle="AI-Powered Diagnostics">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
      >
        {/* Scanner Card */}
        <View style={styles.scanCard}>
          <View style={styles.scanHeader}>
            <View style={styles.scanIcon}>
              <Ionicons name="scan" size={24} color="#fff" />
            </View>
            <View>
              <Text style={styles.scanTitle}>Disease Analysis Engine</Text>
              <Text style={styles.scanSubtitle}>Powered by AI - Describe symptoms for instant diagnosis</Text>
            </View>
          </View>

          {/* Animal Type Selection */}
          <Text style={styles.fieldLabel}>Animal / Crop Type</Text>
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

            {/* Diagnosis */}
            <View style={styles.diagnosisBox}>
              <Text style={styles.diagnosisLabel}>Diagnosis</Text>
              <Text style={styles.diagnosisValue}>{result.diagnosis}</Text>
              <View style={styles.diagnosisMeta}>
                <View style={styles.confidenceBar}>
                  <View style={[styles.confidenceFill, { width: `${result.confidence}%` }]} />
                </View>
                <Text style={styles.confidenceText}>{result.confidence}% confidence</Text>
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
                <Text style={styles.urgencyRecovery}>Est. Recovery: {result.estimatedRecovery}</Text>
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

            {/* Treatments */}
            {result.treatments?.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Recommended Treatments</Text>
                {result.treatments.map((t, i) => (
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
                    <Text style={styles.historyMeta}>{scan.scan_type} | {scan.confidence}% confidence</Text>
                  </View>
                </View>
                <StatusBadge status={scan.severity || 'info'} />
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

const styles = StyleSheet.create({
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
  confidenceBar: { flex: 1, height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
  confidenceFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 3 },
  confidenceText: { fontSize: fontSize.xs, color: colors.textSecondary, fontWeight: '600' },
  urgencyBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.warningBg, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.lg,
  },
  urgencyLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  urgencyRecovery: { fontSize: fontSize.xs, color: colors.textSecondary },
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
