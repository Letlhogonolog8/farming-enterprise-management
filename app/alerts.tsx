import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Alert as RNAlert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import AlertCard from '../components/AlertCard';
import KPICard from '../components/KPICard';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

export default function AlertsPage() {
  const [state] = useAppStore();
  const [alerts, setAlerts] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all');

  const loadData = async () => {
    try {
      const { data, error } = await supabase
        .from('alerts')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      setAlerts(data || []);
    } catch (e: any) {
      RNAlert.alert('Error', e.message || 'Failed to load alerts');
    }
  };

  useEffect(() => {
    loadData();

    const channel = supabase
      .channel(`alerts-changes-${state.currentFarm?.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts', filter: `farm_id=eq.${state.currentFarm?.id}` }, () => loadData())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [state.currentFarm?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const filtered = filter === 'all' ? alerts : alerts.filter(a => a.severity === filter);
  const unresolved = alerts.filter(a => !a.is_resolved);
  const critical = alerts.filter(a => a.severity === 'critical' && !a.is_resolved).length;
  const high = alerts.filter(a => a.severity === 'high' && !a.is_resolved).length;

  const resolveAlert = async (id: string) => {
    RNAlert.alert('Resolve Alert', 'Mark this alert as resolved?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Resolve', style: 'default',
        onPress: async () => {
          await supabase.from('alerts').update({ is_resolved: true, resolved_at: new Date().toISOString() }).eq('id', id);
          loadData();
        },
      },
    ]);
  };

  const filters = [
    { key: 'all', label: 'All', count: alerts.length },
    { key: 'critical', label: 'Critical', count: alerts.filter(a => a.severity === 'critical').length },
    { key: 'high', label: 'High', count: alerts.filter(a => a.severity === 'high').length },
    { key: 'medium', label: 'Medium', count: alerts.filter(a => a.severity === 'medium').length },
    { key: 'info', label: 'Info', count: alerts.filter(a => a.severity === 'info').length },
  ];

  return (
    <AppLayout title="Alerts" subtitle="Alert Center & Notifications">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Unresolved" value={unresolved.length} icon="alert-circle-outline" iconColor="#ef4444" iconBg="#fef2f2" />
          <KPICard title="Critical" value={critical} icon="flame-outline" iconColor="#dc2626" iconBg="#fef2f2" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="High Priority" value={high} icon="warning-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
          <KPICard title="Total Alerts" value={alerts.length} icon="notifications-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
        </View>

        {/* Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          {filters.map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
                {f.label} ({f.count})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Alerts List */}
        <View style={styles.alertsList}>
          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="checkmark-circle" size={48} color={colors.success} />
              <Text style={styles.emptyTitle}>All Clear</Text>
              <Text style={styles.emptyText}>No alerts matching this filter</Text>
            </View>
          ) : (
            filtered.map((alert, i) => (
              <View key={alert.id || i}>
                <AlertCard
                  severity={alert.severity}
                  title={alert.title}
                  message={alert.message}
                  type={alert.alert_type}
                  time={new Date(alert.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  onPress={() => RNAlert.alert(alert.title, `${alert.message}\n\nType: ${alert.alert_type}\nSeverity: ${alert.severity}\nResolved: ${alert.is_resolved ? 'Yes' : 'No'}`)}
                  onDismiss={!alert.is_resolved ? () => resolveAlert(alert.id) : undefined}
                />
                {alert.is_resolved && (
                  <View style={styles.resolvedBadge}>
                    <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                    <Text style={styles.resolvedText}>Resolved</Text>
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  filterScroll: { marginVertical: spacing.lg },
  filterChip: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 999,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginRight: spacing.sm,
  },
  filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  filterTextActive: { color: '#fff' },
  alertsList: { gap: spacing.xs },
  emptyState: { alignItems: 'center', padding: spacing.xxxl, gap: spacing.sm },
  emptyTitle: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  emptyText: { fontSize: fontSize.sm, color: colors.textTertiary },
  resolvedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end',
    marginTop: -spacing.sm, marginBottom: spacing.sm,
  },
  resolvedText: { fontSize: fontSize.xs, color: colors.success, fontWeight: '600' },
});
