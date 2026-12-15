import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize } from '../lib/theme';

/** Icon and grey line shown where a list or chart has nothing yet, as in DataTable. */
export default function EmptyState({ icon = 'file-tray-outline', color = colors.textTertiary, text }: {
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  text: string;
}) {
  return (
    <View style={styles.wrap}>
      <Ionicons name={icon} size={32} color={color} />
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', padding: spacing.xl, gap: spacing.sm },
  text: { fontSize: fontSize.sm, color: colors.textTertiary, textAlign: 'center' },
});
