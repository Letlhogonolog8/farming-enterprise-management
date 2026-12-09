import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import CropPhotos from '../components/CropPhotos';
import CropAnalysisCard from '../components/CropAnalysisCard';
import { Alert } from '../lib/alert';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import {
  MAIZE_CONDITIONS,
  loadExpertCases,
  reviewCropReport,
  stageLabel,
  timeAgo,
  type AiAssessment,
  type ExpertCase,
} from '../lib/agrivoice';

type Tab = 'awaiting_expert' | 'needs_info' | 'verified';

const tabs: { key: Tab; label: string }[] = [
  { key: 'awaiting_expert', label: 'To review' },
  { key: 'needs_info', label: 'Waiting for farmer' },
  { key: 'verified', label: 'Verified' },
];

const OTHER = 'Other';

const assessments: { key: AiAssessment; label: string }[] = [
  { key: 'agrees', label: 'AI was right' },
  { key: 'partly', label: 'Partly right' },
  { key: 'disagrees', label: 'AI was wrong' },
];

/** AgriVoice: queue of maize reports that farmers escalated to an extension officer. */
export default function ExpertCasesPage() {
  const [tab, setTab] = useState<Tab>('awaiting_expert');
  const [cases, setCases] = useState<ExpertCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCases(await loadExpertCases(tab));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    setOpenId(null);
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <AppLayout title="Expert Cases" subtitle="AgriVoice farmer reports">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <Text style={styles.intro}>
          Farmers sent these maize reports for expert review. Check the photos, then confirm the problem or ask for
          more information. Your rating of the AI suggestion helps measure how reliable it is.
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
          {tabs.map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, tab === t.key && styles.tabActive]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
        ) : error ? (
          <View style={styles.empty}>
            <Ionicons name="alert-circle-outline" size={40} color={colors.error} />
            <Text style={styles.emptyText}>{error}</Text>
          </View>
        ) : cases.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="checkmark-done-circle-outline" size={40} color={colors.success} />
            <Text style={styles.emptyText}>No cases here.</Text>
          </View>
        ) : (
          cases.map((item) => (
            <CaseCard
              key={item.id}
              item={item}
              open={openId === item.id}
              onToggle={() => setOpenId(openId === item.id ? null : item.id)}
              onReviewed={load}
            />
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

function CaseCard({ item, open, onToggle, onReviewed }: {
  item: ExpertCase;
  open: boolean;
  onToggle: () => void;
  onReviewed: () => void;
}) {
  const topCause = item.ai_result?.possibleCauses?.[0];
  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.cardHeader} onPress={onToggle}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Maize · {stageLabel(item.growth_stage)}</Text>
          <Text style={styles.meta}>
            {item.farm_name ?? 'Unknown farm'}{item.farm_location ? ` · ${item.farm_location}` : ''}
          </Text>
          <Text style={styles.meta}>
            {item.status === 'verified' ? `Verified ${timeAgo(item.reviewed_at)}` : `Sent ${timeAgo(item.escalated_at)}`}
          </Text>
          {item.status === 'verified' ? (
            <Text style={styles.hint}>Confirmed: {item.expert_diagnosis}</Text>
          ) : topCause ? (
            <Text style={styles.hint}>AI suggests: {topCause.name} (unverified)</Text>
          ) : (
            <Text style={styles.hint}>No AI suggestion</Text>
          )}
        </View>
        <StatusBadge status={item.status} />
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
      </TouchableOpacity>
      {open && <CaseDetail item={item} onReviewed={onReviewed} />}
    </View>
  );
}

function CaseDetail({ item, onReviewed }: { item: ExpertCase; onReviewed: () => void }) {
  const [choice, setChoice] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [notes, setNotes] = useState('');
  const [assessment, setAssessment] = useState<AiAssessment | null>(null);
  const [busy, setBusy] = useState<null | 'verified' | 'needs_info'>(null);

  const submit = async (decision: 'verified' | 'needs_info') => {
    const diagnosis = choice === OTHER ? other.trim() : choice ?? '';
    if (decision === 'verified' && !diagnosis) {
      Alert.alert('Choose the problem', 'Select the confirmed problem, or choose Other and type it.');
      return;
    }
    if (decision === 'verified' && item.ai_result && !assessment) {
      Alert.alert('Rate the AI suggestion', 'Was the AI suggestion right? Your answer helps measure and improve it.');
      return;
    }
    if (decision === 'needs_info' && !notes.trim()) {
      Alert.alert('Add a question', 'Tell the farmer what information or photos you need.');
      return;
    }
    setBusy(decision);
    try {
      await reviewCropReport({ reportId: item.id, decision, diagnosis, notes, aiAssessment: assessment });
      Alert.alert(decision === 'verified' ? 'Diagnosis confirmed' : 'Question sent', 'The farmer has been notified in the app.');
      onReviewed();
    } catch (e: any) {
      Alert.alert('Could not save', e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.detail}>
      <CropPhotos paths={item.photo_paths} size={140} />

      <View style={styles.block}>
        <Text style={styles.label}>Farmer</Text>
        <View style={styles.farmerRow}>
          <Text style={styles.value}>{item.reporter_name ?? 'Unknown'}</Text>
          {!!item.reporter_phone && (
            <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL(`tel:${item.reporter_phone}`)}>
              <Ionicons name="call-outline" size={16} color={colors.primary} />
              <Text style={styles.callText}>{item.reporter_phone}</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.meta}>Reported {timeAgo(item.created_at)}</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>What the farmer sees</Text>
        <Text style={styles.value}>{item.description || 'No description given.'}</Text>
      </View>

      {!!item.farmer_note && (
        <View style={styles.block}>
          <Text style={styles.label}>Farmer's message</Text>
          <Text style={styles.value}>{item.farmer_note}</Text>
        </View>
      )}

      {item.status === 'needs_info' && !!item.expert_notes && (
        <View style={[styles.block, styles.askedBox]}>
          <Text style={styles.label}>You asked</Text>
          <Text style={styles.value}>{item.expert_notes}</Text>
        </View>
      )}

      <View style={styles.block}>
        <Text style={styles.label}>AI suggestion (unverified)</Text>
        {item.ai_result
          ? <CropAnalysisCard analysis={item.ai_result} />
          : <Text style={styles.value}>The AI check did not run for this report.</Text>}
      </View>

      {item.status === 'verified' ? (
        <View style={[styles.block, styles.verifiedBox]}>
          <Text style={styles.label}>Your verdict</Text>
          <Text style={styles.verdict}>{item.expert_diagnosis}</Text>
          {!!item.expert_notes && <Text style={styles.value}>{item.expert_notes}</Text>}
          {!!item.expert_ai_assessment && (
            <Text style={styles.meta}>
              AI rating: {assessments.find((a) => a.key === item.expert_ai_assessment)?.label}
            </Text>
          )}
        </View>
      ) : (
        <View style={[styles.block, styles.reviewBox]}>
          <Text style={styles.reviewTitle}>Your review</Text>

          <Text style={styles.label}>Confirmed problem</Text>
          <View style={styles.chips}>
            {[...MAIZE_CONDITIONS, OTHER].map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.chip, choice === c && styles.chipActive]}
                onPress={() => setChoice(choice === c ? null : c)}
              >
                <Text style={[styles.chipText, choice === c && styles.chipTextActive]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {choice === OTHER && (
            <TextInput
              style={[styles.input, { marginTop: spacing.sm }]}
              placeholder="Type the problem"
              placeholderTextColor={colors.textTertiary}
              value={other}
              onChangeText={setOther}
              maxLength={120}
            />
          )}

          <Text style={[styles.label, styles.spaced]}>Advice or question for the farmer</Text>
          <TextInput
            style={[styles.input, styles.notes]}
            placeholder="e.g. Scout 20 plants in 5 places. If more than 1 in 5 has fresh damage, act now."
            placeholderTextColor={colors.textTertiary}
            value={notes}
            onChangeText={setNotes}
            multiline
            maxLength={2000}
            textAlignVertical="top"
          />

          {!!item.ai_result && (
            <>
              <Text style={[styles.label, styles.spaced]}>Was the AI suggestion right?</Text>
              <View style={styles.chips}>
                {assessments.map((a) => (
                  <TouchableOpacity
                    key={a.key}
                    style={[styles.chip, assessment === a.key && styles.chipActive]}
                    onPress={() => setAssessment(assessment === a.key ? null : a.key)}
                  >
                    <Text style={[styles.chipText, assessment === a.key && styles.chipTextActive]}>{a.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, !!busy && styles.btnDisabled]}
            onPress={() => submit('verified')}
            disabled={!!busy}
          >
            {busy === 'verified'
              ? <ActivityIndicator color="#fff" size="small" />
              : <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />}
            <Text style={styles.primaryBtnText}>Confirm diagnosis</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.outlineBtn, !!busy && styles.btnDisabled]}
            onPress={() => submit('needs_info')}
            disabled={!!busy}
          >
            {busy === 'needs_info'
              ? <ActivityIndicator color={colors.primary} size="small" />
              : <Ionicons name="help-circle-outline" size={18} color={colors.primary} />}
            <Text style={styles.outlineBtnText}>Ask the farmer for more information</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 19, marginBottom: spacing.md },
  tabs: { marginBottom: spacing.lg, flexGrow: 0 },
  tab: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: borderRadius.full,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginRight: spacing.sm,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textSecondary },
  tabTextActive: { color: '#fff' },
  empty: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxxl },
  emptyText: { fontSize: fontSize.md, color: colors.textSecondary, textAlign: 'center' },
  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.lg, marginBottom: spacing.md,
    ...shadows.sm, borderWidth: 1, borderColor: colors.borderLight,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  meta: { fontSize: fontSize.sm, color: colors.textTertiary, marginTop: 2 },
  hint: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: spacing.xs, fontWeight: '600' },
  detail: { marginTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: spacing.lg },
  block: { marginTop: spacing.lg },
  label: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textTertiary, textTransform: 'uppercase', marginBottom: 4 },
  value: { fontSize: fontSize.md, color: colors.text, lineHeight: 20 },
  farmerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  callBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 4,
    borderRadius: borderRadius.full, backgroundColor: colors.primaryBg,
  },
  callText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  askedBox: { backgroundColor: '#fff1f2', borderRadius: borderRadius.md, padding: spacing.md },
  verifiedBox: { backgroundColor: colors.successBg, borderRadius: borderRadius.md, padding: spacing.md },
  verdict: { fontSize: fontSize.xl, fontWeight: '800', color: colors.text, marginBottom: 4 },
  reviewBox: { backgroundColor: colors.bg, borderRadius: borderRadius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  reviewTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  spaced: { marginTop: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, fontWeight: '500', color: colors.textSecondary },
  chipTextActive: { color: '#fff' },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: spacing.md,
    fontSize: fontSize.md, color: colors.text, backgroundColor: colors.surface,
  },
  notes: { height: 90 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, marginTop: spacing.lg,
  },
  primaryBtnText: { fontSize: fontSize.md, fontWeight: '700', color: '#fff' },
  outlineBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, marginTop: spacing.sm,
  },
  outlineBtnText: { fontSize: fontSize.md, fontWeight: '600', color: colors.primary },
  btnDisabled: { opacity: 0.6 },
});
