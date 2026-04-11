import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';

interface AlertCardProps {
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  title: string;
  message: string;
  time?: string;
  type?: string;
  onPress?: () => void;
  onDismiss?: () => void;
}

const severityConfig = {
  critical: { bg: '#fef2f2', border: '#fca5a5', icon: 'alert-circle' as const, color: '#dc2626' },
  high: { bg: '#fff1f2', border: '#fda4af', icon: 'warning' as const, color: '#e11d48' },
  medium: { bg: '#fffbeb', border: '#fcd34d', icon: 'information-circle' as const, color: '#d97706' },
  low: { bg: '#eff6ff', border: '#93c5fd', icon: 'information-circle-outline' as const, color: '#2563eb' },
  info: { bg: '#f0f9ff', border: '#7dd3fc', icon: 'information-outline' as const, color: '#0284c7' },
};

export default function AlertCard({ severity, title, message, time, type, onPress, onDismiss }: AlertCardProps) {
  const config = severityConfig[severity] || severityConfig.info;

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: config.bg, borderLeftColor: config.border }]}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={styles.iconCol}>
        <Ionicons name={config.icon} size={22} color={config.color} />
      </View>
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            {type && (
              <Text style={[styles.typeBadge, { color: config.color }]}>
                {type.toUpperCase()}
              </Text>
            )}
            <Text style={styles.title}>{title}</Text>
          </View>
          {onDismiss && (
            <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.message} numberOfLines={2}>{message}</Text>
        {time && <Text style={styles.time}>{time}</Text>}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: borderRadius.md,
    borderLeftWidth: 4,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  iconCol: {
    paddingTop: 2,
  },
  content: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  headerLeft: {
    flex: 1,
  },
  typeBadge: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  title: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  message: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  time: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    marginTop: 4,
  },
});
