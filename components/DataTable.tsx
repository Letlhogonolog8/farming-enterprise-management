import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';

interface Column {
  key: string;
  title: string;
  width?: number;
  render?: (value: any, row: any) => React.ReactNode;
}

interface DataTableProps {
  title: string;
  columns: Column[];
  data: any[];
  searchable?: boolean;
  onRowPress?: (row: any) => void;
  actions?: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }[];
}

export default function DataTable({ title, columns, data, searchable = true, onRowPress, actions }: DataTableProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const pageSize = 10;

  useEffect(() => {
    setPage(0);
    setSearch('');
  }, [data]);

  const filtered = data.filter(row =>
    search === '' || columns.some(col => {
      const val = row[col.key];
      return val && String(val).toLowerCase().includes(search.toLowerCase());
    })
  );

  const sorted = sortKey
    ? [...filtered].sort((a, b) => {
        const av = a[sortKey] || '';
        const bv = b[sortKey] || '';
        const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      })
    : filtered;

  const paginated = sorted.slice(page * pageSize, (page + 1) * pageSize);
  const totalPages = Math.ceil(sorted.length / pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.headerActions}>
          {actions?.map((action, i) => (
            <TouchableOpacity key={i} style={styles.actionBtn} onPress={action.onPress}>
              <Ionicons name={action.icon} size={16} color={colors.primary} />
              <Text style={styles.actionText}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {searchable && (
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color={colors.textTertiary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search..."
              placeholderTextColor={colors.textTertiary}
              value={search}
              onChangeText={t => { setSearch(t); setPage(0); }}
            />
            {search !== '' && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={16} color={colors.textTertiary} />
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.countText}>{sorted.length} records</Text>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {/* Header Row */}
          <View style={styles.headerRow}>
            {columns.map(col => (
              <TouchableOpacity
                key={col.key}
                style={[styles.headerCell, col.width ? { width: col.width } : { flex: 1, minWidth: 100 }]}
                onPress={() => handleSort(col.key)}
              >
                <Text style={styles.headerCellText}>{col.title}</Text>
                {sortKey === col.key && (
                  <Ionicons
                    name={sortDir === 'asc' ? 'chevron-up' : 'chevron-down'}
                    size={12}
                    color={colors.primary}
                  />
                )}
              </TouchableOpacity>
            ))}
          </View>

          {/* Data Rows */}
          {paginated.length === 0 ? (
            <View style={styles.emptyRow}>
              <Ionicons name="file-tray-outline" size={32} color={colors.textTertiary} />
              <Text style={styles.emptyText}>No records found</Text>
            </View>
          ) : (
            paginated.map((row, idx) => (
              <TouchableOpacity
                key={idx}
                style={[styles.dataRow, idx % 2 === 0 && styles.dataRowAlt]}
                onPress={() => onRowPress?.(row)}
                activeOpacity={onRowPress ? 0.7 : 1}
              >
                {columns.map(col => (
                  <View key={col.key} style={[styles.dataCell, col.width ? { width: col.width } : { flex: 1, minWidth: 100 }]}>
                    {col.render ? col.render(row[col.key], row) : (
                      <Text style={styles.dataCellText} numberOfLines={1}>{row[col.key] ?? '-'}</Text>
                    )}
                  </View>
                ))}
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>

      {/* Pagination */}
      {totalPages > 1 && (
        <View style={styles.pagination}>
          <TouchableOpacity
            style={[styles.pageBtn, page === 0 && styles.pageBtnDisabled]}
            onPress={() => setPage(Math.max(0, page - 1))}
            disabled={page === 0}
          >
            <Ionicons name="chevron-back" size={16} color={page === 0 ? colors.textTertiary : colors.primary} />
          </TouchableOpacity>
          <Text style={styles.pageText}>Page {page + 1} of {totalPages}</Text>
          <TouchableOpacity
            style={[styles.pageBtn, page >= totalPages - 1 && styles.pageBtnDisabled]}
            onPress={() => setPage(Math.min(totalPages - 1, page + 1))}
            disabled={page >= totalPages - 1}
          >
            <Ionicons name="chevron-forward" size={16} color={page >= totalPages - 1 ? colors.textTertiary : colors.primary} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  title: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  actionText: {
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '600',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    flex: 1,
    maxWidth: 300,
    height: 36,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
    height: 36,
  },
  countText: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
    marginLeft: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerCell: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: 4,
  },
  headerCellText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  dataRowAlt: {
    backgroundColor: '#fafbfc',
  },
  dataCell: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    justifyContent: 'center',
  },
  dataCellText: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  emptyRow: {
    padding: spacing.xxxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textTertiary,
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  pageBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.md,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnDisabled: {
    opacity: 0.5,
  },
  pageText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
});
