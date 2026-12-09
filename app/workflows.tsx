import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import AppLayout from '../components/AppLayout';
import KPICard from '../components/KPICard';
import StatusBadge from '../components/StatusBadge';
import FormModal from '../components/FormModal';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

export default function WorkflowsPage() {
  const [state] = useAppStore();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState('all');

  const { data: workflows = [], isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['workflows', state.currentFarm?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workflows')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!state.currentFarm?.id,
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updateData: any = { status, updated_at: new Date().toISOString() };
      if (status === 'completed') updateData.completed_at = new Date().toISOString();
      const { error } = await supabase.from('workflows').update(updateData).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workflows', state.currentFarm?.id] });
    },
    onError: (error: any) => Alert.alert('Error', error.message),
  });

  const insertMutation = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      const { error } = await supabase.from('workflows').insert({
        farm_id: state.currentFarm?.id,
        workflow_type: data.workflow_type,
        title: data.title,
        description: data.description,
        priority: data.priority || 'medium',
        status: 'pending',
        due_date: data.due_date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setShowForm(false);
      queryClient.invalidateQueries({ queryKey: ['workflows', state.currentFarm?.id] });
      Alert.alert('Success', 'Workflow created');
    },
    onError: (error: any) => Alert.alert('Error', error.message),
  });

  const filtered = filter === 'all' ? workflows : workflows.filter(w => w.status === filter);
  const pending = workflows.filter(w => w.status === 'pending').length;
  const inProgress = workflows.filter(w => w.status === 'in_progress').length;
  const approved = workflows.filter(w => w.status === 'approved').length;

  const getTypeIcon = (type: string): keyof typeof Ionicons.glyphMap => {
    const map: Record<string, keyof typeof Ionicons.glyphMap> = {
      purchase_order: 'cart', vaccination: 'medkit', maintenance: 'construct',
      breeding: 'heart', inspection: 'search', harvest: 'leaf',
    };
    return map[type] || 'document';
  };

  const getStatusActions = (status: string) => {
    switch (status) {
      case 'pending': return [{ label: 'Approve', status: 'approved', color: colors.success }, { label: 'Reject', status: 'rejected', color: colors.error }];
      case 'approved': return [{ label: 'Start', status: 'in_progress', color: colors.info }];
      case 'in_progress': return [{ label: 'Complete', status: 'completed', color: colors.success }];
      default: return [];
    }
  };

  const filters = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'completed', label: 'Completed' },
  ];

  useEffect(() => {
    const channel = supabase
      .channel(`workflows-changes-${state.currentFarm?.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workflows', filter: `farm_id=eq.${state.currentFarm?.id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['workflows', state.currentFarm?.id] });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, state.currentFarm?.id]);

  return (
    <AppLayout title="Workflows" subtitle="Tasks, Approvals & Processes">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Pending" value={pending} icon="time-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
          <KPICard title="In Progress" value={inProgress} icon="play-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Approved" value={approved} icon="checkmark-circle-outline" iconColor="#10b981" iconBg="#ecfdf5" />
          <KPICard title="Total" value={workflows.length} icon="git-branch-outline" iconColor="#8b5cf6" iconBg="#f5f3ff" />
        </View>

        {/* Add Button */}
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowForm(true)}>
          <Ionicons name="add-circle" size={20} color="#fff" />
          <Text style={styles.addBtnText}>Create Workflow</Text>
        </TouchableOpacity>

        {/* Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          {filters.map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Loading State */}
        {isLoading && <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />}

        {/* Workflow Cards */}
        {!isLoading && filtered.map((wf, i) => (
          <View key={wf.id || i} style={styles.wfCard}>
            <View style={styles.wfHeader}>
              <View style={styles.wfIconWrap}>
                <Ionicons name={getTypeIcon(wf.workflow_type)} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.wfTitle}>{wf.title}</Text>
                <Text style={styles.wfType}>{wf.workflow_type?.replace(/_/g, ' ').toUpperCase()}</Text>
              </View>
              <StatusBadge status={wf.priority} />
            </View>

            {wf.description && (
              <Text style={styles.wfDesc} numberOfLines={2}>{wf.description}</Text>
            )}

            <View style={styles.wfMeta}>
              <View style={styles.wfMetaItem}>
                <Ionicons name="flag" size={14} color={colors.textTertiary} />
                <StatusBadge status={wf.status} />
              </View>
              {wf.due_date && (
                <View style={styles.wfMetaItem}>
                  <Ionicons name="calendar" size={14} color={colors.textTertiary} />
                  <Text style={styles.wfMetaText}>
                    {new Date(wf.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </Text>
                </View>
              )}
            </View>

            {/* Action Buttons */}
            {getStatusActions(wf.status).length > 0 && (
              <View style={styles.wfActions}>
                {getStatusActions(wf.status).map((action, ai) => (
                  <TouchableOpacity
                    key={ai}
                    style={[styles.wfActionBtn, { backgroundColor: action.color }]}
                    onPress={() => updateMutation.mutate({ id: wf.id, status: action.status })}
                    disabled={updateMutation.isPending}
                  >
                    <Text style={styles.wfActionText}>{action.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ))}

        <View style={{ height: 40 }} />
      </ScrollView>

      <FormModal
        visible={showForm}
        title="New Workflow"
        fields={[
          { key: 'title', label: 'Title', required: true, placeholder: 'e.g. Treat sick cattle' },
          { key: 'workflow_type', label: 'Type', type: 'select', required: true, options: [
            { label: 'Purchase Order', value: 'purchase_order' },
            { label: 'Vaccination', value: 'vaccination' },
            { label: 'Maintenance', value: 'maintenance' },
            { label: 'Breeding', value: 'breeding' },
            { label: 'Inspection', value: 'inspection' },
            { label: 'Harvest', value: 'harvest' },
          ]},
          { key: 'priority', label: 'Priority', type: 'select', required: true, options: [
            { label: 'Low', value: 'low' },
            { label: 'Medium', value: 'medium' },
            { label: 'High', value: 'high' },
            { label: 'Critical', value: 'critical' },
          ], defaultValue: 'medium' },
          { key: 'due_date', label: 'Due Date', type: 'date', placeholder: 'YYYY-MM-DD' },
          { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Workflow details...' },
        ]}
        onClose={() => setShowForm(false)}
        onSubmit={(data) => insertMutation.mutate(data)}
        submitLabel="Create"
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: borderRadius.md, alignSelf: 'flex-start', marginVertical: spacing.md,
  },
  addBtnText: { color: '#fff', fontWeight: '600', fontSize: fontSize.md },
  filterScroll: { marginBottom: spacing.lg },
  filterChip: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 999,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginRight: spacing.sm,
  },
  filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  filterTextActive: { color: '#fff' },
  wfCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.lg,
    marginBottom: spacing.md, ...shadows.sm, borderWidth: 1, borderColor: colors.borderLight,
  },
  wfHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  wfIconWrap: { width: 36, height: 36, borderRadius: borderRadius.md, backgroundColor: colors.primaryBg, alignItems: 'center', justifyContent: 'center' },
  wfTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  wfType: { fontSize: 10, fontWeight: '700', color: colors.primary, marginTop: 2, letterSpacing: 0.5 },
  wfDesc: { fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 20 },
  wfMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.xs },
  wfMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wfMetaText: { fontSize: fontSize.xs, color: colors.textTertiary, fontWeight: '500' },
  wfActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.borderLight },
  wfActionBtn: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: borderRadius.sm },
  wfActionText: { color: '#fff', fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
});
