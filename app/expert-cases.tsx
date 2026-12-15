import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import FilterChips from '../components/FilterChips';
import KPICard from '../components/KPICard';
import StatusBadge from '../components/StatusBadge';
import CropPhotos from '../components/CropPhotos';
import CropAnalysisCard from '../components/CropAnalysisCard';
import { Alert } from '../lib/alert';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import {
  MAIZE_CONDITIONS,
  countExpertCases,
  loadExpertCases,
  reviewCropReport,
  stageLabel,
  timeAgo,
  type AiAssessment,
  type ExpertCase,
  type ExpertCaseCounts,
} from '../lib/agrivoice';

type Tab = 'awaiting_expert' | 'needs_info' | 'verified';

const emptyText: Record<Tab, string> = {
  awaiting_expert: 'No cases to review. Farmers send them here from their maize checks.',
  needs_info: 'No farmers owe you an answer.',
  verified: 'No verified cases yet.',
};

const tabs: { key: Tab; label: string }[] = [
  { key: 'awaiting_expert', label: 'To Review' },
  { key: 'needs_info', label: 'Waiting for Farmer' },
  { key: 'verified', label: 'Verified' },
];

const OTHER = 'Other';
const problems = [...MAIZE_CONDITIONS, OTHER].map((name) => ({ key: name as string, label: name as string }));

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
  const [counts, setCounts] = useState<ExpertCaseCounts | null>(null);

  const load = useCallback(async () => {
    countExpertCases().then(setCounts, () => setCounts(null));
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
    <AppLayout title="Expert Cases" subtitle="AgriVoice Farmer Reports">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="To Review" value={counts?.toReview ?? '–'} icon="clipboard-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
          <KPICard title="Waiting for Farmer" value={counts?.waitingForFarmer ?? '–'} icon="chatbubble-ellipses-outline" iconColor="#ef4444" iconBg="#fef2f2" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Verified" value={counts?.verified ?? '–'} icon="checkmark-circle-outline" iconColor="#10b981" iconBg="#ecfdf5" />
          <KPICard
            title="AI Was Right"
            value={counts?.aiRated ? `${counts.aiRight} of ${counts.aiRated}` : '–'}
            icon="analytics-outline"
            iconColor="#3b82f6"
            iconBg="#eff6ff"
            subtitle={counts && !counts.aiRated ? 'No ratings yet' : 'From officer ratings'}
          />
        </View>

        <FilterChips options={tabs} value={tab} onChange={setTab} style={styles.tabs} />

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
        ) : error ? (
          <Card><EmptyState icon="alert-circle-outline" color={colors.error} text={error} /></Card>
        ) : cases.length === 0 ? (
          <Card>
            <EmptyState icon="checkmark-done-circle-outline" color={colors.success} text={emptyText[tab]} />
          </Card>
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
        <View style={styles.cardIcon}>
          <Ionicons name="leaf" size={20} color={colors.primary} />
        </View>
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
        <View><StatusBadge status={item.status} /></View>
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
          <FilterChips options={problems} value={choice} onChange={(key) => setChoice(choice === key ? null : key)} />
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
              <FilterChips options={assessments} value={assessment} onChange={(key) => setAssessment(assessment === key ? null : key)} />
            </>
          )}

          <Button
            label="Confirm Diagnosis"
            icon="checkmark-circle-outline"
            onPress={() => submit('verified')}
            loading={busy === 'verified'}
            disabled={!!busy}
            style={styles.confirm}
          />
          <Button
            variant="tint"
            label="Ask the Farmer for More Information"
            icon="help-circle-outline"
            onPress={() => submit('needs_info')}
            loading={busy === 'needs_info'}
            disabled={!!busy}
            style={styles.ask}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  tabs: { marginTop: spacing.xs, marginBottom: spacing.lg },
  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.lg, marginBottom: spacing.md,
    ...shadows.sm, borderWidth: 1, borderColor: colors.borderLight,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcon: {
    width: 36, height: 36, borderRadius: borderRadius.md, backgroundColor: colors.primaryBg,
    alignItems: 'center', justifyContent: 'center',
  },
  cardTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  meta: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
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
  verdict: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text, marginBottom: 4 },
  reviewBox: { backgroundColor: colors.bg, borderRadius: borderRadius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  reviewTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  spaced: { marginTop: spacing.md },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: spacing.md,
    fontSize: fontSize.md, color: colors.text, backgroundColor: colors.surface,
  },
  notes: { height: 90 },
  confirm: { marginTop: spacing.lg },
  ask: { marginTop: spacing.sm },
});
