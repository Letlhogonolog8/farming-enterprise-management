import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';

export interface Chip<K extends string> {
  key: K;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Short explanation shown after the label, for choices that need one. */
  hint?: string;
}

/** The pill filters used across the app (Livestock, Alerts, Workflows). */
export default function FilterChips<K extends string>({ options, value, onChange, style }: {
  options: readonly Chip<K>[];
  value: K | null;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, style]}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <TouchableOpacity
            key={o.key}
            style={[styles.chip, selected && styles.chipActive]}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            {o.icon && <Ionicons name={o.icon} size={16} color={selected ? '#fff' : colors.textSecondary} />}
            <Text style={[styles.text, selected && styles.textActive]}>
              {o.label}
              {!!o.hint && <Text style={[styles.hint, selected && styles.textActive]}>  {o.hint}</Text>}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  text: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  hint: { fontSize: fontSize.xs, color: colors.textTertiary, fontWeight: '400' },
  textActive: { color: '#fff' },
});
