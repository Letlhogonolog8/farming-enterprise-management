import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import KPICard from '../components/KPICard';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import FormModal from '../components/FormModal';
import PaginationControls from '../components/PaginationControls';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

const PAGE_SIZE = 50;

export default function LivestockPage() {
  const [state] = useAppStore();
  const [animals, setAnimals] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const loadData = async () => {
    try {
      const { data, error } = await supabase
        .from('livestock')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      setAnimals(data || []);
      setHasMore((data || []).length === PAGE_SIZE);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load livestock data');
    }
  };

  useEffect(() => {
    loadData();

    const channel = supabase
      .channel(`livestock-changes-${state.currentFarm?.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'livestock', filter: `farm_id=eq.${state.currentFarm?.id}` }, () => loadData())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [page, state.currentFarm?.id]);

  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const filtered = filter === 'all' ? animals : animals.filter(a => a.animal_type === filter);

  const stats = {
    total: animals.length,
    cattle: animals.filter(a => a.animal_type === 'cattle').length,
    sheep: animals.filter(a => a.animal_type === 'sheep').length,
    healthy: animals.filter(a => a.health_status === 'healthy').length,
    treatment: animals.filter(a => a.health_status === 'under_treatment').length,
  };

  const handleAddAnimal = async (data: Record<string, string>) => {
    const { error } = await supabase.from('livestock').insert({
      farm_id: state.currentFarm?.id,
      tag_id: data.tag_id,
      animal_type: data.animal_type,
      breed: data.breed,
      gender: data.gender,
      weight_kg: data.weight_kg ? parseFloat(data.weight_kg) : null,
      pen_location: data.pen_location,
      health_status: 'healthy',
      status: 'active',
    });
    if (error) {
      Alert.alert('Error', error.message);
    } else {
      setShowForm(false);
      loadData();
      Alert.alert('Success', 'Animal registered successfully');
    }
  };

  const columns = [
    { key: 'tag_id', title: 'Tag ID', width: 80 },
    { key: 'animal_type', title: 'Type', width: 80, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text, textTransform: 'capitalize' }}>{v}</Text>
    )},
    { key: 'breed', title: 'Breed', width: 100 },
    { key: 'gender', title: 'Gender', width: 70, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary, textTransform: 'capitalize' }}>{v}</Text>
    )},
    { key: 'weight_kg', title: 'Weight', width: 80, render: (v: number) => (
      <Text style={{ fontSize: 12, color: colors.text, fontWeight: '500' }}>{v ? `${v} kg` : '-'}</Text>
    )},
    { key: 'health_status', title: 'Health', width: 110, render: (v: string) => <StatusBadge status={v} /> },
    { key: 'pen_location', title: 'Location', width: 80 },
  ];

  const filters = [
    { key: 'all', label: 'All' },
    { key: 'cattle', label: 'Cattle' },
    { key: 'sheep', label: 'Sheep' },
    { key: 'goat', label: 'Goats' },
    { key: 'pig', label: 'Pigs' },
  ];

  const formFields = [
    { key: 'tag_id', label: 'Tag ID', required: true, placeholder: 'e.g., CTL-006' },
    { key: 'animal_type', label: 'Animal Type', type: 'select' as const, required: true, options: [
      { label: 'Cattle', value: 'cattle' },
      { label: 'Sheep', value: 'sheep' },
      { label: 'Goat', value: 'goat' },
      { label: 'Pig', value: 'pig' },
    ]},
    { key: 'breed', label: 'Breed', placeholder: 'e.g., Angus' },
    { key: 'gender', label: 'Gender', type: 'select' as const, options: [
      { label: 'Male', value: 'male' },
      { label: 'Female', value: 'female' },
    ]},
    { key: 'weight_kg', label: 'Weight (kg)', type: 'number' as const, placeholder: 'e.g., 450' },
    { key: 'pen_location', label: 'Pen Location', placeholder: 'e.g., Pen A1' },
  ];

  return (
    <AppLayout title="Livestock" subtitle="Animal Registry & Management">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* KPI Row */}
        <View style={styles.kpiRow}>
          <KPICard title="Total Animals" value={stats.total} icon="paw-outline" change={`${stats.healthy} healthy`} changeType="up" />
          <KPICard title="Cattle" value={stats.cattle} icon="ellipse-outline" iconColor="#059669" iconBg="#ecfdf5" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Sheep" value={stats.sheep} icon="ellipse-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
          <KPICard title="Under Treatment" value={stats.treatment} icon="medkit-outline" iconColor="#ef4444" iconBg="#fef2f2" />
        </View>

        {/* Filters */}
        <View style={styles.filterRow}>
          {filters.map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Data Table */}
        <DataTable
          title={`Livestock Registry (${filtered.length})`}
          columns={columns}
          data={filtered}
          actions={[
            { label: 'Add Animal', icon: 'add-circle-outline', onPress: () => setShowForm(true) },
          ]}
          onRowPress={(row) => Alert.alert(row.tag_id, `${row.breed} ${row.animal_type}\nWeight: ${row.weight_kg}kg\nHealth: ${row.health_status}\nLocation: ${row.pen_location}`)}
        />

        <PaginationControls
          page={page}
          hasMore={hasMore}
          onPrevious={() => setPage(current => Math.max(0, current - 1))}
          onNext={() => setPage(current => current + 1)}
        />

        <View style={{ height: 40 }} />
      </ScrollView>

      <FormModal
        visible={showForm}
        title="Register New Animal"
        fields={formFields}
        onClose={() => setShowForm(false)}
        onSubmit={handleAddAnimal}
        submitLabel="Register"
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginVertical: spacing.lg,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  filterTextActive: { color: '#fff' },
});
