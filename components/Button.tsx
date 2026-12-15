import React from 'react';
import { Text, StyleSheet, TouchableOpacity, ActivityIndicator, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  /** solid: the main action, like "Create Workflow". tint: everything else, like "Add Crop". */
  variant?: 'solid' | 'tint';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export default function Button({
  label, onPress, icon, variant = 'solid', loading = false, disabled = false, style, accessibilityLabel,
}: ButtonProps) {
  const color = variant === 'solid' ? '#fff' : colors.primary;
  return (
    <TouchableOpacity
      style={[styles.btn, variant === 'solid' ? styles.solid : styles.tint, (disabled || loading) && styles.disabled, style]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : icon ? <Ionicons name={icon} size={18} color={color} /> : null}
      <Text style={[styles.text, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
  },
  solid: { backgroundColor: colors.primary },
  tint: { backgroundColor: colors.primaryBg },
  disabled: { opacity: 0.6 },
  text: { fontSize: fontSize.md, fontWeight: '600', flexShrink: 1 },
});
