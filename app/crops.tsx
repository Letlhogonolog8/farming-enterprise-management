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

const growthStages = ['planning', 'germination', 'seedling', 'vegetative', 'flowering', 'mature', 'harvest', 'completed'];
const PAGE_SIZE = 50;

export default function CropsPage() {
  const [state] = useAppStore();
  const [crops, setCrops] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const loadData = async () => {
    try {
      const { data, error } = await supabase
        .from('crops')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      setCrops(data || []);
      setHasMore((data || []).length === PAGE_SIZE);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load crops data');
    }
  };

  useEffect(() => { loadData(); }, [page, state.currentFarm?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const totalHectares = crops.reduce((s, c) => s + (parseFloat(c.field_size_hectares) || 0), 0);
  const activeCrops = crops.filter(c => c.status === 'active').length;
  const totalYield = crops.reduce((s, c) => s + (parseFloat(c.yield_estimate_kg) || 0), 0);

  const stageDistribution = growthStages.map(stage => ({
    label: stage.charAt(0).toUpperCase() + stage.slice(1),
    value: crops.filter(c => c.growth_stage === stage).length,
  })).filter(d => d.value > 0);

  const columns = [
    { key: 'crop_name', title: 'Crop', width: 100, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{v}</Text>
    )},
    { key: 'variety', title: 'Variety', width: 120 },
    { key: 'field_name', title: 'Field', width: 100 },
    { key: 'field_size_hectares', title: 'Size (ha)', width: 80, render: (v: number) => (
      <Text style={{ fontSize: 12, color: colors.text }}>{v}</Text>
    )},
    { key: 'growth_stage', title: 'Stage', width: 110, render: (v: string) => <StatusBadge status={v} /> },
    { key: 'planting_date', title: 'Planted', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '-'}</Text>
    )},
    { key: 'expected_harvest', title: 'Harvest', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '-'}</Text>
    )},
    { key: 'irrigation_type', title: 'Irrigation', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary, textTransform: 'capitalize' }}>{v?.replace('_', ' ') || '-'}</Text>
    )},
  ];

  const handleAddCrop = async (data: Record<string, string>) => {
    const { error } = await supabase.from('crops').insert({
      farm_id: state.currentFarm?.id,
      crop_name: data.crop_name,
      variety: data.variety,
      field_name: data.field_name,
      field_size_hectares: data.field_size_hectares ? parseFloat(data.field_size_hectares) : null,
      growth_stage: data.growth_stage || 'planning',
      irrigation_type: data.irrigation_type,
      status: 'active',
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowForm(false); loadData(); Alert.alert('Success', 'Crop added successfully'); }
  };

  const formFields = [
    { key: 'crop_name', label: 'Crop Name', required: true, placeholder: 'e.g., Corn' },
    { key: 'variety', label: 'Variety', placeholder: 'e.g., Pioneer P1197' },
    { key: 'field_name', label: 'Field Name', required: true, placeholder: 'e.g., North Field' },
    { key: 'field_size_hectares', label: 'Field Size (hectares)', type: 'number' as const, placeholder: 'e.g., 200' },
    { key: 'growth_stage', label: 'Growth Stage', type: 'select' as const, options: growthStages.map(s => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: s })) },
    { key: 'irrigation_type', label: 'Irrigation Type', type: 'select' as const, options: [
      { label: 'Center Pivot', value: 'center_pivot' },
      { label: 'Drip', value: 'drip' },
      { label: 'Flood', value: 'flood' },
      { label: 'Rainfed', value: 'rainfed' },
    ]},
  ];

  return (
    <AppLayout title="Crops" subtitle="Field & Crop Management">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Active Crops" value={activeCrops} icon="leaf-outline" iconColor="#059669" iconBg="#ecfdf5" />
          <KPICard title="Total Area" value={`${totalHectares} ha`} icon="map-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Est. Yield" value={`${(totalYield / 1000).toFixed(0)}t`} icon="analytics-outline" iconColor="#f59e0b" iconBg="#fffbeb" subtitle="Total estimated" />
          <KPICard title="Varieties" value={new Set(crops.map(c => c.crop_name)).size} icon="flower-outline" iconColor="#8b5cf6" iconBg="#f5f3ff" />
        </View>

        <View style={{ marginVertical: spacing.md }}>
          <MiniChart title="Growth Stage Distribution" data={stageDistribution} type="bar" height={140} />
        </View>

        <DataTable
          title={`Crop Registry (${crops.length})`}
          columns={columns}
          data={crops}
          actions={[{ label: 'Add Crop', icon: 'add-circle-outline', onPress: () => setShowForm(true) }]}
          onRowPress={(row) => Alert.alert(row.crop_name, `Variety: ${row.variety}\nField: ${row.field_name} (${row.field_size_hectares} ha)\nStage: ${row.growth_stage}\nIrrigation: ${row.irrigation_type}\nSoil: ${row.soil_type}`)}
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
        title="Add New Crop"
        fields={formFields}
        onClose={() => setShowForm(false)}
        onSubmit={handleAddCrop}
        submitLabel="Add Crop"
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
});
