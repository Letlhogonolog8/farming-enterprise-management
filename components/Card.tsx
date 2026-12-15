import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';

interface CardProps {
  title?: string;
  subtitle?: string;
  /** Tinted button on the right of the title, like "Add Crop" on the tables. */
  action?: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void };
  /** Anything else for the right of the title, such as a status badge. */
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** White card with the same header as DataTable, for content that is not a table. */
export default function Card({ title, subtitle, action, right, children, style }: CardProps) {
  return (
    <View style={[styles.card, style]}>
      {!!title && (
        <View style={styles.header}>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>{title}</Text>
            {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          </View>
          {right}
          {action && (
            <TouchableOpacity style={styles.actionBtn} onPress={action.onPress} accessibilityRole="button">
              {action.icon && <Ionicons name={action.icon} size={16} color={colors.primary} />}
              <Text style={styles.actionText}>{action.label}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  titleWrap: { flex: 1 },
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  actionText: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '600' },
  body: { padding: spacing.lg },
});
