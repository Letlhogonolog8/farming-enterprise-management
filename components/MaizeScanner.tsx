import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Alert } from '../lib/alert';
import StatusBadge from './StatusBadge';
import CropPhotos from './CropPhotos';
import CropAnalysisCard from './CropAnalysisCard';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import {
  MAIZE_STAGES,
  MAX_PHOTOS,
  analyseCropReport,
  createCropReport,
  escalateCropReport,
  listCropReports,
  preparePhoto,
  stageLabel,
  timeAgo,
  type CropReport,
  type MaizeStage,
} from '../lib/agrivoice';

type Busy = null | 'photo' | 'uploading' | 'analysing' | 'sending';

/**
 * AgriVoice farmer flow (Phase 1, maize): photos -> AI possible causes -> optional escalation
 * to an extension officer -> expert response.
 */
export default function MaizeScanner({ onShowReport }: { onShowReport?: () => void }) {
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [stage, setStage] = useState<MaizeStage | null>(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [active, setActive] = useState<CropReport | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [reports, setReports] = useState<CropReport[]>([]);
  const [listError, setListError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    try {
      setReports(await listCropReports());
      setListError(null);
    } catch (e: any) {
      setListError(e.message);
    }
  }, []);

  useEffect(() => { loadReports(); }, [loadReports]);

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
    try {
      const analysis = await analyseCropReport(report.id);
      setActive({ ...report, status: 'ai_analysed', ai_result: analysis });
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
    setNote('');
    setActive(report);
    onShowReport?.();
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

  const openReport = (report: CropReport) => {
    setActive(report);
    setAiError(null);
    setNote('');
    onShowReport?.();
  };

  const canEscalate = active && ['submitted', 'ai_analysed', 'needs_info'].includes(active.status) && busy !== 'analysing';
  const isReply = active?.status === 'needs_info';

  return (
    <View>
      {/* Current report */}
      {active && (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Your maize report</Text>
              <Text style={styles.meta}>{stageLabel(active.growth_stage)} · {timeAgo(active.created_at)}</Text>
            </View>
            <StatusBadge status={active.status} size="md" />
            <TouchableOpacity onPress={() => setActive(null)} accessibilityLabel="Close report" style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textTertiary} />
            </TouchableOpacity>
          </View>

          <View style={styles.section}><CropPhotos paths={active.photo_paths} /></View>
          {!!active.description && <Text style={styles.quote}>“{active.description}”</Text>}

          <View style={styles.section}>
            {busy === 'analysing' ? (
              <View style={styles.infoRow}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.body}>Checking your photos. This can take up to a minute…</Text>
              </View>
            ) : active.ai_result ? (
              <CropAnalysisCard analysis={active.ai_result} />
            ) : active.status === 'submitted' ? (
              <View style={[styles.notice, styles.noticeError]}>
                <Text style={styles.noticeTitle}>No AI suggestions yet</Text>
                <Text style={styles.body}>{aiError ?? 'The AI check did not finish for this report.'}</Text>
                <TouchableOpacity style={styles.linkBtn} onPress={() => runAnalysis(active)} disabled={!!busy}>
                  <Ionicons name="refresh" size={16} color={colors.primary} />
                  <Text style={styles.linkBtnText}>Try the AI check again</Text>
                </TouchableOpacity>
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
              <Text style={styles.consent}>
                The extension officer will see your photos and description, your farm name and location, and your name
                and phone number.
              </Text>
              <TouchableOpacity style={[styles.primaryBtn, !!busy && styles.btnDisabled]} onPress={escalate} disabled={!!busy}>
                {busy === 'sending'
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Ionicons name="send" size={18} color="#fff" />}
                <Text style={styles.primaryBtnText}>{isReply ? 'Send reply' : 'Send to extension officer'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* New check */}
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.headerIcon}><Ionicons name="leaf" size={22} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Maize crop check</Text>
            <Text style={styles.meta}>
              Photograph the problem. AI suggests possible causes, and an extension officer can confirm them.
            </Text>
          </View>
        </View>

        <Text style={styles.fieldLabel}>
          Photos * <Text style={styles.fieldHint}>({photoUris.length}/{MAX_PHOTOS})</Text>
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
            <TouchableOpacity style={styles.outlineBtn} onPress={() => addPhotos('camera')} disabled={!!busy}>
              <Ionicons name="camera-outline" size={18} color={colors.primary} />
              <Text style={styles.outlineBtnText}>Take photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.outlineBtn} onPress={() => addPhotos('library')} disabled={!!busy}>
              <Ionicons name="images-outline" size={18} color={colors.primary} />
              <Text style={styles.outlineBtnText}>Choose photo</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.fieldLabel}>Growth stage</Text>
        <View style={styles.chips}>
          {MAIZE_STAGES.map((s) => {
            const selected = stage === s.key;
            return (
              <TouchableOpacity
                key={s.key}
                style={[styles.chip, selected && styles.chipActive]}
                onPress={() => setStage(selected ? null : s.key)}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>{s.label}</Text>
                <Text style={[styles.chipHint, selected && styles.chipTextActive]}>{s.hint}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.fieldLabel}>What do you see? <Text style={styles.fieldHint}>(optional)</Text></Text>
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

        <TouchableOpacity
          style={[styles.primaryBtn, styles.submitBtn, (!!busy || photoUris.length === 0) && styles.btnDisabled]}
          onPress={submit}
          disabled={!!busy}
        >
          {busy === 'uploading' || busy === 'analysing'
            ? <ActivityIndicator color="#fff" size="small" />
            : <Ionicons name="search" size={20} color="#fff" />}
          <Text style={styles.primaryBtnText}>
            {busy === 'uploading' ? 'Sending photos…' : busy === 'analysing' ? 'Checking your maize…' : 'Check my maize'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* History */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>My maize reports</Text>
          <TouchableOpacity onPress={loadReports} accessibilityLabel="Refresh reports">
            <Ionicons name="refresh" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
        {listError ? (
          <Text style={[styles.meta, styles.section]}>{listError}</Text>
        ) : reports.length === 0 ? (
          <Text style={[styles.meta, styles.section]}>No reports yet. Your checks will appear here.</Text>
        ) : (
          reports.map((r) => (
            <TouchableOpacity
              key={r.id}
              style={[styles.reportRow, active?.id === r.id && styles.reportRowActive]}
              onPress={() => openReport(r)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.reportTitle} numberOfLines={1}>{reportHeadline(r)}</Text>
                <Text style={styles.meta}>{stageLabel(r.growth_stage)} · {timeAgo(r.created_at)}</Text>
              </View>
              <StatusBadge status={r.status} />
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))
        )}
      </View>
    </View>
  );
}

function reportHeadline(r: CropReport): string {
  if (r.expert_diagnosis) return r.expert_diagnosis;
  const top = r.ai_result?.possibleCauses?.[0];
  if (!top) return 'Not checked yet';
  return top.type === 'unclear' ? 'Unclear - needs an expert' : `Possibly ${top.name}`;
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
  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.xl, marginBottom: spacing.lg,
    ...shadows.md, borderWidth: 1, borderColor: colors.borderLight,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerIcon: {
    width: 44, height: 44, borderRadius: borderRadius.lg, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  meta: { fontSize: fontSize.sm, color: colors.textTertiary, marginTop: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  closeBtn: { padding: 4 },
  section: { marginTop: spacing.md },
  fieldLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.xs },
  fieldHint: { fontWeight: '400', color: colors.textTertiary },
  tip: { fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.sm },
  photoRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm, flexWrap: 'wrap' },
  thumb: { width: 88, height: 88, borderRadius: borderRadius.md, backgroundColor: colors.borderLight },
  thumbLoading: { alignItems: 'center', justifyContent: 'center' },
  removePhoto: { position: 'absolute', top: -8, right: -8, backgroundColor: colors.surface, borderRadius: 11 },
  photoButtons: { flexDirection: 'row', gap: spacing.sm },
  outlineBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md,
  },
  outlineBtnText: { fontSize: fontSize.md, fontWeight: '600', color: colors.primary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  chipHint: { fontSize: fontSize.xs, color: colors.textTertiary },
  chipTextActive: { color: '#fff' },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, padding: spacing.md,
    fontSize: fontSize.md, color: colors.text, backgroundColor: colors.bg,
  },
  textArea: { height: 90 },
  noteInput: { height: 70, marginTop: spacing.sm, backgroundColor: colors.surface },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: spacing.md, marginTop: spacing.md,
  },
  submitBtn: { paddingVertical: spacing.lg, marginTop: spacing.xl },
  primaryBtnText: { fontSize: fontSize.lg, fontWeight: '700', color: '#fff' },
  btnDisabled: { opacity: 0.6 },
  quote: { fontSize: fontSize.sm, color: colors.textSecondary, fontStyle: 'italic', marginTop: spacing.sm, lineHeight: 19 },
  body: { fontSize: fontSize.sm, color: colors.textSecondary, lineHeight: 19, flexShrink: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  notice: { borderRadius: borderRadius.md, padding: spacing.md, marginTop: spacing.md, gap: 4 },
  noticePlain: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  noticeWarn: { backgroundColor: colors.warningBg },
  noticeError: { backgroundColor: colors.errorBg },
  noticeSuccess: { backgroundColor: colors.successBg },
  noticeTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  diagnosis: { fontSize: fontSize.xl, fontWeight: '800', color: colors.text },
  consent: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: spacing.sm, lineHeight: 15 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  linkBtnText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary },
  reportRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  reportRowActive: { backgroundColor: colors.primaryBg, marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm, borderRadius: borderRadius.md },
  reportTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
});
