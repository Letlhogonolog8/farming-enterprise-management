import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { borderRadius, colors, fontSize, spacing } from '../lib/theme';

interface PaginationControlsProps {
  page: number;
  hasMore: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

export default function PaginationControls({ page, hasMore, onPrevious, onNext }: PaginationControlsProps) {
  return (
    <View style={styles.container}>
      <TouchableOpacity style={[styles.button, page === 0 && styles.disabled]} onPress={onPrevious} disabled={page === 0}>
        <Ionicons name="chevron-back" size={16} color={page === 0 ? colors.textTertiary : colors.primary} />
        <Text style={[styles.label, page === 0 && styles.disabledText]}>Previous</Text>
      </TouchableOpacity>
      <Text style={styles.pageText}>Page {page + 1}</Text>
      <TouchableOpacity style={[styles.button, !hasMore && styles.disabled]} onPress={onNext} disabled={!hasMore}>
        <Text style={[styles.label, !hasMore && styles.disabledText]}>Next</Text>
        <Ionicons name="chevron-forward" size={16} color={!hasMore ? colors.textTertiary : colors.primary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    color: colors.primary,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  disabledText: {
    color: colors.textTertiary,
  },
  pageText: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
});
