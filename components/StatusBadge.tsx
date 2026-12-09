import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, borderRadius, fontSize, spacing } from '../lib/theme';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

const statusConfig: Record<string, { bg: string; text: string; label?: string }> = {
  // Health
  healthy: { bg: colors.successBg, text: colors.success },
  under_treatment: { bg: colors.warningBg, text: colors.warning, label: 'Treatment' },
  quarantined: { bg: colors.errorBg, text: colors.error },
  deceased: { bg: '#f1f5f9', text: '#64748b' },
  
  // Status
  active: { bg: colors.successBg, text: colors.success },
  inactive: { bg: '#f1f5f9', text: '#64748b' },
  planned: { bg: colors.infoBg, text: colors.info },
  completed: { bg: colors.successBg, text: colors.success },
  
  // Orders
  pending: { bg: colors.warningBg, text: colors.warning },
  approved: { bg: colors.successBg, text: colors.success },
  rejected: { bg: colors.errorBg, text: colors.error },
  in_progress: { bg: colors.infoBg, text: colors.info, label: 'In Progress' },
  draft: { bg: '#f1f5f9', text: '#64748b' },
  submitted: { bg: colors.infoBg, text: colors.info },
  ordered: { bg: '#ede9fe', text: '#7c3aed' },
  received: { bg: colors.successBg, text: colors.success },
  cancelled: { bg: colors.errorBg, text: colors.error },
  
  // Inventory
  in_stock: { bg: colors.successBg, text: colors.success, label: 'In Stock' },
  low_stock: { bg: colors.warningBg, text: colors.warning, label: 'Low Stock' },
  out_of_stock: { bg: colors.errorBg, text: colors.error, label: 'Out of Stock' },
  
  // Payment
  paid: { bg: colors.successBg, text: colors.success },
  unpaid: { bg: colors.errorBg, text: colors.error },
  partial: { bg: colors.warningBg, text: colors.warning },
  
  // Severity
  critical: { bg: colors.errorBg, text: colors.error },
  high: { bg: '#fff1f2', text: '#e11d48' },
  medium: { bg: colors.warningBg, text: colors.warning },
  low: { bg: colors.infoBg, text: colors.info },
  info: { bg: colors.infoBg, text: colors.info },
  
  // Growth stages
  planning: { bg: '#f1f5f9', text: '#64748b' },
  germination: { bg: '#ecfdf5', text: '#059669' },
  seedling: { bg: '#ecfdf5', text: '#10b981' },
  vegetative: { bg: '#ecfdf5', text: '#047857' },
  flowering: { bg: '#fef3c7', text: '#d97706' },
  mature: { bg: '#dbeafe', text: '#2563eb' },
  harvest: { bg: '#fce7f3', text: '#db2777' },
  
  // AgriVoice crop reports
  ai_analysed: { bg: colors.infoBg, text: colors.info, label: 'AI suggestions' },
  awaiting_expert: { bg: colors.warningBg, text: colors.warning, label: 'Waiting for expert' },
  needs_info: { bg: '#fff1f2', text: '#e11d48', label: 'Needs more info' },
  verified: { bg: colors.successBg, text: colors.success, label: 'Expert verified' },

  // Default
  default: { bg: '#f1f5f9', text: '#64748b' },
};

export default function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.default;
  const label = config.label || status.replace(/_/g, ' ');
  
  return (
    <View style={[styles.badge, { backgroundColor: config.bg }, size === 'md' && styles.badgeMd]}>
      <View style={[styles.dot, { backgroundColor: config.text }]} />
      <Text style={[styles.text, { color: config.text }, size === 'md' && styles.textMd]}>
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    gap: 4,
    alignSelf: 'flex-start',
  },
  badgeMd: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  textMd: {
    fontSize: fontSize.sm,
  },
});
