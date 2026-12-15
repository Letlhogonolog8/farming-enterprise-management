import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import StatusBadge from './StatusBadge';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { reportHeadline, stageLabel, timeAgo, type CropReport } from '../lib/agrivoice';

/** A maize report in a list (AgriVoice page and Dashboard). */
export default function CropReportRow({ report, selected = false, onPress }: {
  report: CropReport;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[styles.row, selected && styles.rowSelected]} onPress={onPress} accessibilityRole="button">
      <View style={styles.icon}>
        <Ionicons name="leaf" size={18} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>{reportHeadline(report)}</Text>
        <Text style={styles.meta}>{stageLabel(report.growth_stage)} · {timeAgo(report.created_at)}</Text>
      </View>
      <View><StatusBadge status={report.status} /></View>
      <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  rowSelected: {
    backgroundColor: colors.primaryBg,
    marginHorizontal: -spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  meta: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 1 },
});
