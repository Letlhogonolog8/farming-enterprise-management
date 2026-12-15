import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from '../lib/alert';
import Button from './Button';
import Card from './Card';
import CropAnalysisCard from './CropAnalysisCard';
import CropPhotos from './CropPhotos';
import CropReportRow from './CropReportRow';
import EmptyState from './EmptyState';
import FilterChips from './FilterChips';
import KPICard from './KPICard';
import StatusBadge from './StatusBadge';
import VoiceInput from './VoiceInput';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import {
  MAIZE_STAGES,
  MAX_PHOTOS,
  analyseCropReport,
  countCropReports,
  createCropReport,
  escalateCropReport,
  listCropReports,
  preparePhoto,
  stageLabel,
  timeAgo,
  translateCropReport,
  type CropReport,
  type CropReportCounts,
  type MaizeStage,
} from '../lib/agrivoice';
import type { LanguageCode, LanguageSupport } from '../lib/language';

type Busy = null | 'photo' | 'uploading' | 'analysing' | 'sending';

/**
 * AgriVoice farmer flow (Phase 1, maize): photos -> AI possible causes -> optional escalation
 * to an extension officer -> expert response.
 */
export default function MaizeScanner({
  toolbar,
  openReportId,
  onShowReport,
  language,
  support,
}: {
  /** Page controls shown between the figures and the cards, where other pages have their filters. */
  toolbar: React.ReactNode;
  /** Report to open when the page was reached from a link to it. */
  openReportId?: string;
  /** Called with the position of the open report inside this component. */
  onShowReport?: (y: number) => void;
  /** The farmer's language for answers and voice typing. */
  language: LanguageCode;
  support: LanguageSupport[] | null;
}) {
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [stage, setStage] = useState<MaizeStage | null>(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [active, setActive] = useState<CropReport | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [languageNotice, setLanguageNotice] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [note, setNote] = useState('');
  const [reports, setReports] = useState<CropReport[]>([]);
  const [counts, setCounts] = useState<CropReportCounts | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const reportY = useRef(0);
  const linkedId = useRef<string | null>(null);

  const loadReports = useCallback(async () => {
    countCropReports().then(setCounts, () => setCounts(null));
    try {
      setReports(await listCropReports());
      setListError(null);
    } catch (e: any) {
      setListError(e.message);
    }
  }, []);

  useEffect(() => { loadReports(); }, [loadReports]);

  const openReport = useCallback((report: CropReport) => {
    setActive(report);
    setAiError(null);
    setLanguageNotice(null);
    setNote('');
    onShowReport?.(reportY.current);
  }, [onShowReport]);

  useEffect(() => {
    if (!openReportId || linkedId.current === openReportId) return;
    const linked = reports.find((r) => r.id === openReportId);
    if (!linked) return;
    linkedId.current = openReportId; // once, so closing the report keeps it closed
    openReport(linked);
  }, [openReportId, reports, openReport]);

  const addPhotos = async (source: 'camera' | 'library') => {
    const remaining = MAX_PHOTOS - photoUris.length;
    if (remaining <= 0) return;

    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission needed',
        source === 'camera'
          ? 'Allow camera access so you can photograph your maize.'
          : 'Allow photo access so you can choose a picture of your maize.',
      );
      return;
    }

    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: remaining,
        });
    if (result.canceled) return;

    setBusy('photo');
    try {
      const prepared = await Promise.all(
        result.assets.slice(0, remaining).map((a) => preparePhoto(a.uri, a.width, a.height)),
      );
      setPhotoUris((current) => [...current, ...prepared].slice(0, MAX_PHOTOS));
    } catch (e: any) {
      Alert.alert('Photo problem', e.message || 'Could not use that photo. Please try another one.');
    } finally {
      setBusy(null);
    }
  };

  const runAnalysis = async (report: CropReport) => {
    setBusy('analysing');
    setAiError(null);
    setLanguageNotice(null);
    try {
      const { analysis, notice } = await analyseCropReport(report.id, language);
      setActive({ ...report, status: 'ai_analysed', ai_result: analysis });
      setLanguageNotice(notice);
    } catch (e: any) {
      setAiError(e.message);
    } finally {
      setBusy(null);
      loadReports();
    }
  };

  const submit = async () => {
    if (photoUris.length === 0) {
      Alert.alert('Add a photo', 'Take at least one clear photo of the affected maize plants.');
      return;
    }
    setBusy('uploading');
    setAiError(null);
    let report: CropReport;
    try {
      report = await createCropReport({ photoUris, growthStage: stage, description });
    } catch (e: any) {
      setBusy(null);
      Alert.alert('Could not send the report', e.message);
      return;
    }
    setPhotoUris([]);
    setDescription('');
    setStage(null);
    openReport(report);
    await runAnalysis(report);
  };

  const escalate = async () => {
    if (!active) return;
    if (active.status === 'needs_info' && !note.trim()) {
      Alert.alert('Add your answer', "Answer the extension officer's question before sending.");
      return;
    }
    setBusy('sending');
    try {
      const updated = await escalateCropReport(active.id, note);
      setActive(updated);
      setNote('');
      Alert.alert('Sent to an extension officer', 'You will get an alert in the app when they respond.');
      loadReports();
    } catch (e: any) {
      Alert.alert('Could not send', e.message);
    } finally {
      setBusy(null);
    }
  };

  const translate = async () => {
    if (!active) return;
    setTranslating(true);
    try {
      const analysis = await translateCropReport(active.id, language);
      setActive((current) => (current?.id === active.id ? { ...current, ai_result: analysis } : current));
      setLanguageNotice(null);
      loadReports();
    } catch (e: any) {
      Alert.alert('Could not translate', e.message);
    } finally {
      setTranslating(false);
    }
  };

  const appendSpoken = (setter: (update: (current: string) => string) => void) => (text: string) =>
    setter((current) => (current.trim() ? `${current.trim()} ${text}` : text));

  const canEscalate = active && ['submitted', 'ai_analysed', 'needs_info'].includes(active.status) && busy !== 'analysing';
  const isReply = active?.status === 'needs_info';

  return (
    <View>
      <View style={styles.kpiRow}>
        <KPICard title="Maize Checks" value={counts?.total ?? '–'} icon="scan-outline" iconColor="#059669" iconBg="#ecfdf5" />
        <KPICard title="With an Officer" value={counts?.awaitingExpert ?? '–'} icon="time-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
      </View>
      <View style={styles.kpiRow}>
        <KPICard title="Needs Your Reply" value={counts?.needsInfo ?? '–'} icon="chatbubble-ellipses-outline" iconColor="#ef4444" iconBg="#fef2f2" />
        <KPICard title="Expert Verified" value={counts?.verified ?? '–'} icon="checkmark-circle-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
      </View>

      {toolbar}

      {/* Current report. The wrapper is always there so its position is known before a report opens. */}
      <View onLayout={(e) => { reportY.current = e.nativeEvent.layout.y; }}>
        {active && (
          <Card
            title="Your Maize Report"
            subtitle={`${stageLabel(active.growth_stage)} · ${timeAgo(active.created_at)}`}
            right={
              <>
                <View><StatusBadge status={active.status} size="md" /></View>
                <TouchableOpacity onPress={() => setActive(null)} accessibilityLabel="Close report" style={styles.closeBtn}>
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
              </>
            }
          >
            <CropPhotos paths={active.photo_paths} />
            {!!active.description && <Text style={styles.quote}>“{active.description}”</Text>}

            <View style={styles.section}>
              {busy === 'analysing' ? (
                <View style={styles.infoRow}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.body}>Checking your photos. This can take up to a minute…</Text>
                </View>
              ) : active.ai_result ? (
                <>
                  {!!languageNotice && (
                    <View style={[styles.notice, styles.noticePlain, styles.languageNotice]}>
                      <Text style={styles.body}>{languageNotice}</Text>
                    </View>
                  )}
                  <CropAnalysisCard
                    analysis={active.ai_result}
                    language={language}
                    onTranslate={translate}
                    translating={translating}
                  />
                </>
              ) : active.status === 'submitted' ? (
                <View style={[styles.notice, styles.noticeError]}>
                  <Text style={styles.noticeTitle}>No AI suggestions yet</Text>
                  <Text style={styles.body}>{aiError ?? 'The AI check did not finish for this report.'}</Text>
                  <Button
                    label="Try the AI Check Again"
                    icon="refresh"
                    onPress={() => runAnalysis(active)}
                    disabled={!!busy}
                    style={styles.spaced}
                  />
                </View>
              ) : null}
            </View>

            <ExpertStatus report={active} />

            {canEscalate && (
              <View style={[styles.notice, active.ai_result?.recommendExpert && !isReply ? styles.noticeWarn : styles.noticePlain]}>
                <Text style={styles.noticeTitle}>{isReply ? 'Reply to the extension officer' : 'Ask an extension officer'}</Text>
                {!isReply && (
                  <Text style={styles.body}>
                    {active.ai_result?.recommendExpert
                      ? `We recommend an expert looks at this.${active.ai_result.expertReason ? ` ${active.ai_result.expertReason}` : ''}`
                      : 'Not sure about the AI suggestions? An extension officer can look at your report and confirm the problem.'}
                  </Text>
                )}
                <TextInput
                  style={[styles.input, styles.noteInput]}
                  placeholder={isReply ? 'Answer their question…' : 'Anything else they should know? (optional)'}
                  placeholderTextColor={colors.textTertiary}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={1000}
                  textAlignVertical="top"
                />
                <VoiceInput language={language} support={support} onText={appendSpoken(setNote)} disabled={!!busy} />
                <Text style={styles.consent}>
                  The extension officer will see your photos and description, your farm name and location, and your name
                  and phone number.
                </Text>
                <Button
                  label={isReply ? 'Send Reply' : 'Send to Extension Officer'}
                  icon="send"
                  onPress={escalate}
                  loading={busy === 'sending'}
                  disabled={!!busy}
                  style={styles.spaced}
                />
              </View>
            )}
          </Card>
        )}
      </View>

      {/* New check */}
      <Card
        title="New Maize Check"
        subtitle="AI suggests possible causes from your photos. An extension officer can confirm them."
      >
        <Text style={[styles.fieldLabel, styles.firstLabel]}>
          Photos<Text style={styles.required}> *</Text> <Text style={styles.fieldHint}>({photoUris.length}/{MAX_PHOTOS})</Text>
        </Text>
        <Text style={styles.tip}>Get close to the damaged leaves, in daylight. Add one photo of the whole plant.</Text>
        {(photoUris.length > 0 || busy === 'photo') && (
          <View style={styles.photoRow}>
            {photoUris.map((uri) => (
              <View key={uri}>
                <Image source={{ uri }} style={styles.thumb} />
                <TouchableOpacity
                  style={styles.removePhoto}
                  onPress={() => setPhotoUris((current) => current.filter((u) => u !== uri))}
                  accessibilityLabel="Remove photo"
                >
                  <Ionicons name="close-circle" size={22} color={colors.error} />
                </TouchableOpacity>
              </View>
            ))}
            {busy === 'photo' && (
              <View style={[styles.thumb, styles.thumbLoading]}><ActivityIndicator color={colors.primary} /></View>
            )}
          </View>
        )}
        {photoUris.length < MAX_PHOTOS && (
          <View style={styles.photoButtons}>
            <Button variant="tint" label="Take Photo" icon="camera-outline" onPress={() => addPhotos('camera')} disabled={!!busy} style={styles.photoButton} />
            <Button variant="tint" label="Choose Photo" icon="images-outline" onPress={() => addPhotos('library')} disabled={!!busy} style={styles.photoButton} />
          </View>
        )}

        <Text style={styles.fieldLabel}>Growth Stage</Text>
        <FilterChips options={MAIZE_STAGES} value={stage} onChange={(key) => setStage(stage === key ? null : key)} />

        <Text style={styles.fieldLabel}>What do you see?</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="e.g. Holes in the leaves and sawdust-like droppings in the funnel"
          placeholderTextColor={colors.textTertiary}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={2000}
          textAlignVertical="top"
        />
        <VoiceInput language={language} support={support} onText={appendSpoken(setDescription)} disabled={!!busy} />

        <Button
          label={busy === 'uploading' ? 'Sending photos…' : busy === 'analysing' ? 'Checking your maize…' : 'Check My Maize'}
          icon="scan"
          onPress={submit}
          loading={busy === 'uploading' || busy === 'analysing'}
          disabled={!!busy}
          style={styles.submitBtn}
        />
      </Card>

      {/* History */}
      <Card
        title={`My Maize Reports (${counts?.total ?? reports.length})`}
        action={{ label: 'Refresh', icon: 'refresh', onPress: loadReports }}
      >
        {listError ? (
          <EmptyState icon="alert-circle-outline" color={colors.error} text={listError} />
        ) : reports.length === 0 ? (
          <EmptyState text="No reports yet. Your checks will appear here." />
        ) : (
          <>
            {reports.map((r) => (
              <CropReportRow key={r.id} report={r} selected={active?.id === r.id} onPress={() => openReport(r)} />
            ))}
            {!!counts && counts.total > reports.length && (
              <Text style={styles.listNote}>Showing your latest {reports.length} reports.</Text>
            )}
          </>
        )}
      </Card>
    </View>
  );
}

function ExpertStatus({ report }: { report: CropReport }) {
  if (report.status === 'awaiting_expert') {
    return (
      <View style={[styles.notice, styles.noticeWarn]}>
        <Text style={styles.noticeTitle}>Waiting for an extension officer</Text>
        <Text style={styles.body}>
          Sent {timeAgo(report.escalated_at)}. You will get an alert in the app when they respond.
        </Text>
        {!!report.farmer_note && <Text style={styles.quote}>Your message: {report.farmer_note}</Text>}
      </View>
    );
  }
  if (report.status === 'needs_info') {
    return (
      <View style={[styles.notice, styles.noticeError]}>
        <Text style={styles.noticeTitle}>The extension officer needs more information</Text>
        {!!report.expert_notes && <Text style={styles.body}>{report.expert_notes}</Text>}
      </View>
    );
  }
  if (report.status === 'verified') {
    return (
      <View style={[styles.notice, styles.noticeSuccess]}>
        <View style={styles.infoRow}>
          <Ionicons name="checkmark-circle" size={18} color={colors.success} />
          <Text style={styles.noticeTitle}>Confirmed by an extension officer</Text>
        </View>
        <Text style={styles.diagnosis}>{report.expert_diagnosis}</Text>
        {!!report.expert_notes && <Text style={styles.body}>{report.expert_notes}</Text>}
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  closeBtn: { padding: 4 },
  section: { marginTop: spacing.md },
  spaced: { marginTop: spacing.md },
  fieldLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  firstLabel: { marginTop: 0, marginBottom: spacing.xs },
  fieldHint: { fontWeight: '400', color: colors.textTertiary },
  required: { color: colors.error },
  tip: { fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md },
  photoRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md, flexWrap: 'wrap' },
  thumb: { width: 88, height: 88, borderRadius: borderRadius.md, backgroundColor: colors.borderLight },
  thumbLoading: { alignItems: 'center', justifyContent: 'center' },
  removePhoto: { position: 'absolute', top: -8, right: -8, backgroundColor: colors.surface, borderRadius: 11 },
  photoButtons: { flexDirection: 'row', gap: spacing.md },
  photoButton: { flex: 1, paddingHorizontal: spacing.sm },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: spacing.md,
    fontSize: fontSize.md, color: colors.text, backgroundColor: colors.bg,
  },
  textArea: { height: 100 },
  noteInput: { height: 70, marginTop: spacing.sm, backgroundColor: colors.surface },
  submitBtn: { marginTop: spacing.lg },
  quote: { fontSize: fontSize.sm, color: colors.textSecondary, fontStyle: 'italic', marginTop: spacing.sm, lineHeight: 19 },
  body: { fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 19, flexShrink: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  notice: { borderRadius: borderRadius.md, padding: spacing.md, marginTop: spacing.md, gap: 4 },
  noticePlain: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  noticeWarn: { backgroundColor: colors.warningBg },
  noticeError: { backgroundColor: colors.errorBg },
  noticeSuccess: { backgroundColor: colors.successBg },
  noticeTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  languageNotice: { marginTop: 0, marginBottom: spacing.md },
  diagnosis: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  consent: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: spacing.sm, lineHeight: 15 },
  listNote: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: spacing.md, textAlign: 'center' },
});
