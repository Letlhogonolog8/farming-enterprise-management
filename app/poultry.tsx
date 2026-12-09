import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import KPICard from '../components/KPICard';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import MiniChart from '../components/MiniChart';
import FormModal from '../components/FormModal';
import PaginationControls from '../components/PaginationControls';
import { colors, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

const PAGE_SIZE = 50;

export default function PoultryPage() {
  const [state] = useAppStore();
  const [flocks, setFlocks] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const loadData = async () => {
    try {
      const { data, error } = await supabase
        .from('poultry_flocks')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      setFlocks(data || []);
      setHasMore((data || []).length === PAGE_SIZE);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load poultry data');
    }
  };

  useEffect(() => { loadData(); }, [page, state.currentFarm?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const totalBirds = flocks.reduce((s, f) => s + (f.current_count || 0), 0);
  const totalMortality = flocks.reduce((s, f) => s + (f.mortality_count || 0), 0);
  const mortalityRate = flocks.reduce((s, f) => s + (f.initial_count || 0), 0);
  const avgMortality = mortalityRate > 0 ? ((totalMortality / mortalityRate) * 100).toFixed(1) : '0';

  const flockDistribution = flocks.map((f, i) => ({
    label: f.flock_name?.replace('Batch ', 'B').replace('Flock', 'Flk') || `Flock ${i + 1}`,
    value: f.current_count || 0,
  }));

  const columns = [
    { key: 'flock_name', title: 'Flock', width: 120 },
    { key: 'bird_type', title: 'Type', width: 80, render: (v: string) => (
      <Text style={{ fontSize: 12, textTransform: 'capitalize', color: colors.text }}>{v}</Text>
    )},
    { key: 'breed', title: 'Breed', width: 110 },
    { key: 'current_count', title: 'Count', width: 70, render: (v: number) => (
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{v?.toLocaleString()}</Text>
    )},
    { key: 'mortality_count', title: 'Mortality', width: 80, render: (v: number, row: any) => (
      <Text style={{ fontSize: 12, color: v > 100 ? colors.error : colors.textSecondary }}>
        {v} ({row.initial_count > 0 ? ((v / row.initial_count) * 100).toFixed(1) : 0}%)
      </Text>
    )},
    { key: 'age_weeks', title: 'Age', width: 70, render: (v: number) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{v} wks</Text>
    )},
    { key: 'house_number', title: 'House', width: 70 },
    { key: 'status', title: 'Status', width: 90, render: (v: string) => <StatusBadge status={v} /> },
  ];

  const handleAddFlock = async (data: Record<string, string>) => {
    const count = parseInt(data.initial_count) || 0;
    const { error } = await supabase.from('poultry_flocks').insert({
      farm_id: state.currentFarm?.id,
      flock_name: data.flock_name,
      bird_type: data.bird_type,
      breed: data.breed,
      initial_count: count,
      current_count: count,
      house_number: data.house_number,
      batch_date: new Date().toISOString().split('T')[0],
      status: 'active',
      age_weeks: 0,
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowForm(false); loadData(); Alert.alert('Success', 'Flock added successfully'); }
  };

  const formFields = [
    { key: 'flock_name', label: 'Flock Name', required: true, placeholder: 'e.g., Layer Batch D' },
    { key: 'bird_type', label: 'Bird Type', type: 'select' as const, required: true, options: [
      { label: 'Chicken', value: 'chicken' },
      { label: 'Turkey', value: 'turkey' },
      { label: 'Duck', value: 'duck' },
      { label: 'Guinea Fowl', value: 'guinea_fowl' },
    ]},
    { key: 'breed', label: 'Breed', placeholder: 'e.g., Hy-Line Brown' },
    { key: 'initial_count', label: 'Initial Count', type: 'number' as const, required: true, placeholder: 'e.g., 2500' },
    { key: 'house_number', label: 'House Number', placeholder: 'e.g., House 7' },
  ];

  return (
    <AppLayout title="Poultry" subtitle="Flock Management & Production">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Total Birds" value={totalBirds.toLocaleString()} icon="egg-outline" iconColor="#f59e0b" iconBg="#fffbeb" change={`${flocks.length} flocks`} changeType="neutral" />
          <KPICard title="Mortality Rate" value={`${avgMortality}%`} icon="trending-down-outline" iconColor="#ef4444" iconBg="#fef2f2" change={`${totalMortality} total`} changeType="down" />
        </View>

        <MiniChart title="Flock Distribution" data={flockDistribution} type="bar" height={150} />

        <View style={{ height: spacing.lg }} />

        <DataTable
          title={`Poultry Flocks (${flocks.length})`}
          columns={columns}
          data={flocks}
          actions={[
            { label: 'Add Flock', icon: 'add-circle-outline', onPress: () => setShowForm(true) },
          ]}
          onRowPress={(row) => Alert.alert(row.flock_name, `${row.breed} ${row.bird_type}\nCount: ${row.current_count?.toLocaleString()}\nMortality: ${row.mortality_count} (${row.initial_count > 0 ? ((row.mortality_count / row.initial_count) * 100).toFixed(1) : 0}%)\nAge: ${row.age_weeks} weeks\nHouse: ${row.house_number}`)}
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
        title="Add New Flock"
        fields={formFields}
        onClose={() => setShowForm(false)}
        onSubmit={handleAddFlock}
        submitLabel="Add Flock"
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
});
