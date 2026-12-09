import React, { useEffect, useState } from 'react';
import { View, Text, Image, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { getPhotoUrls } from '../lib/agrivoice';

/** Shows a report's private photos using short-lived signed links. */
export default function CropPhotos({ paths, size = 96 }: { paths: string[]; size?: number }) {
  const pathsKey = paths.join('|');
  const [urls, setUrls] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUrls(null);
    setFailed(false);
    getPhotoUrls(pathsKey.split('|').filter(Boolean))
      .then((u) => { if (!cancelled) setUrls(u); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [pathsKey]);

  if (failed) return <Text style={styles.error}>Photos could not be loaded.</Text>;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {urls === null
        ? paths.map((p) => (
            <View key={p} style={[styles.placeholder, { width: size, height: size }]}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ))
        : urls.map((uri) => (
            <Image
              key={uri}
              source={{ uri }}
              style={[styles.photo, { width: size, height: size }]}
              accessibilityLabel="Photo of the affected maize"
            />
          ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  photo: { borderRadius: borderRadius.md, backgroundColor: colors.borderLight },
  placeholder: {
    borderRadius: borderRadius.md, backgroundColor: colors.borderLight,
    alignItems: 'center', justifyContent: 'center',
  },
  error: { fontSize: fontSize.sm, color: colors.textTertiary },
});
