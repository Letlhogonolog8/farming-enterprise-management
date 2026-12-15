import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import EmptyState from './EmptyState';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';

interface MiniChartProps {
  title: string;
  data: { label: string; value: number; color?: string }[];
  type?: 'bar' | 'horizontal' | 'donut';
  height?: number;
}

export default function MiniChart({ title, data, type = 'bar', height = 200 }: MiniChartProps) {
  const maxVal = Math.max(...data.map(d => d.value), 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  const chartColors = [colors.chart1, colors.chart2, colors.chart3, colors.chart4, colors.chart5, colors.chart6];

  if (total === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <EmptyState icon="bar-chart-outline" text="Nothing recorded yet" />
      </View>
    );
  }

  if (type === 'horizontal') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.horizontalChart}>
          {data.map((d, i) => (
            <View key={i} style={styles.hBarRow}>
              <Text style={styles.hBarLabel} numberOfLines={1}>{d.label}</Text>
              <View style={styles.hBarTrack}>
                <View
                  style={[
                    styles.hBarFill,
                    {
                      width: `${(d.value / maxVal) * 100}%`,
                      backgroundColor: d.color || chartColors[i % chartColors.length],
                    },
                  ]}
                />
              </View>
              <Text style={styles.hBarValue}>{d.value.toLocaleString()}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (type === 'donut') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.donutContainer}>
          <View style={styles.donutRing}>
            <Text style={styles.donutTotal}>{total.toLocaleString()}</Text>
            <Text style={styles.donutLabel}>Total</Text>
          </View>
          <View style={styles.donutLegend}>
            {data.map((d, i) => (
              <View key={i} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: d.color || chartColors[i % chartColors.length] }]} />
                <Text style={styles.legendLabel} numberOfLines={1}>{d.label}</Text>
                <Text style={styles.legendValue}>{d.value.toLocaleString()}</Text>
                <Text style={styles.legendPct}>{total > 0 ? ((d.value / total) * 100).toFixed(0) : 0}%</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

  // Bar chart
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <View style={[styles.barChart, { height }]}>
        {data.map((d, i) => (
          <View key={i} style={styles.barCol}>
            <Text style={styles.barValue}>{d.value >= 1000 ? `${(d.value / 1000).toFixed(1)}k` : d.value}</Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    height: `${(d.value / maxVal) * 100}%`,
                    backgroundColor: d.color || chartColors[i % chartColors.length],
                  },
                ]}
              />
            </View>
            <Text style={styles.barLabel} numberOfLines={1}>{d.label}</Text>
          </View>
        ))}
      </View>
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
  },
  title: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.lg,
  },
  // Bar chart
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  barValue: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  barTrack: {
    width: '80%',
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: borderRadius.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: borderRadius.sm,
    minHeight: 4,
  },
  barLabel: {
    fontSize: 9,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  // Horizontal bar
  horizontalChart: {
    gap: spacing.md,
  },
  hBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  hBarLabel: {
    width: 70,
    fontSize: fontSize.xs,
    color: colors.textSecondary,
  },
  hBarTrack: {
    flex: 1,
    height: 20,
    backgroundColor: colors.bg,
    borderRadius: borderRadius.sm,
    overflow: 'hidden',
  },
  hBarFill: {
    height: '100%',
    borderRadius: borderRadius.sm,
  },
  hBarValue: {
    width: 50,
    fontSize: fontSize.xs,
    color: colors.text,
    fontWeight: '600',
    textAlign: 'right',
  },
  // Donut
  donutContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  donutRing: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 12,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutTotal: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
  },
  donutLabel: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
  },
  donutLegend: {
    flex: 1,
    gap: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.textSecondary,
  },
  legendValue: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.text,
    width: 45,
    textAlign: 'right',
  },
  legendPct: {
    fontSize: fontSize.xs,
    color: colors.textTertiary,
    width: 30,
    textAlign: 'right',
  },
});
