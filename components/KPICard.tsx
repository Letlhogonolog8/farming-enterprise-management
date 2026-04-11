import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';

interface KPICardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'up' | 'down' | 'neutral';
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  iconBg?: string;
  subtitle?: string;
}

export default function KPICard({ title, value, change, changeType = 'neutral', icon, iconColor, iconBg, subtitle }: KPICardProps) {
  const getChangeColor = () => {
    if (changeType === 'up') return colors.success;
    if (changeType === 'down') return colors.error;
    return colors.textTertiary;
  };

  const getChangeIcon = (): keyof typeof Ionicons.glyphMap => {
    if (changeType === 'up') return 'trending-up';
    if (changeType === 'down') return 'trending-down';
    return 'remove-outline';
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.iconContainer, { backgroundColor: iconBg || colors.primaryBg }]}>
          <Ionicons name={icon} size={20} color={iconColor || colors.primary} />
        </View>
        {change && (
          <View style={[styles.changeBadge, { backgroundColor: changeType === 'up' ? colors.successBg : changeType === 'down' ? colors.errorBg : colors.borderLight }]}>
            <Ionicons name={getChangeIcon()} size={12} color={getChangeColor()} />
            <Text style={[styles.changeText, { color: getChangeColor() }]}>{change}</Text>
          </View>
        )}
      </View>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    flex: 1,
    minWidth: 150,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
    gap: 2,
  },
  changeText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
  value: {
    fontSize: fontSize.xxl,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  title: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  subtitle: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 2,
  },
});
