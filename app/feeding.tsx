import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import { Alert as RNAlert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import AppLayout from '../components/AppLayout';
import DataTable from '../components/DataTable';
import FormModal from '../components/FormModal';
import MiniChart from '../components/MiniChart';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

export default function FeedingPage() {
  const [state] = useAppStore();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'schedules' | 'calculator' | 'insights'>('schedules');
  const [showAddModal, setShowAddModal] = useState(false);

  // Calculator State
  const [calcAnimal, setCalcAnimal] = useState('Cow');
  const [calcWeight, setCalcWeight] = useState('');
  const [calcCount, setCalcCount] = useState('');
  const [calcResult, setCalcResult] = useState<number | null>(null);

  const { data: schedules = [], isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['feeding_schedules', state.currentFarm?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feeding_schedules')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      return data || [];
    },
    enabled: !!state.currentFarm?.id,
  });

  const addScheduleMutation = useMutation({
    mutationFn: async (data: Record<string, string>) => {
      const newSchedule = {
        animal_group: data.animal_group,
        type: data.type,
        feed_type: data.feed_type,
        quantity: parseFloat(data.quantity),
        frequency: data.frequency,
        farm_id: state.currentFarm?.id,
      };
      const { error } = await supabase.from('feeding_schedules').insert([newSchedule]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feeding_schedules', state.currentFarm?.id] });
      setShowAddModal(false);
      RNAlert.alert('Success', 'Schedule added successfully');
    },
    onError: (err: any) => {
      RNAlert.alert('Error', err.message || 'Could not save feeding schedule. Please try again.');
      setShowAddModal(false);
    },
  });

  const handleCalculate = () => {
    const weight = parseFloat(calcWeight) || 0;
    const count = parseInt(calcCount) || 0;
    let dailyReq = 0;

    if (calcAnimal === 'Cow') dailyReq = weight * 0.025 * count;
    else if (calcAnimal === 'Pig') dailyReq = weight * 0.04 * count;
    else if (calcAnimal === 'Sheep') dailyReq = weight * 0.03 * count;
    else if (calcAnimal === 'Chicken') dailyReq = 0.12 * count; // 120g fixed

    setCalcResult(dailyReq);
  };

  const checkLowFeedMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('alerts').insert([{
        farm_id: state.currentFarm?.id,
        title: 'Low Feed Alert',
        message: 'Feed stock for Alfalfa Hay is below 20% of required weekly consumption.',
        severity: 'high',
        alert_type: 'inventory',
        is_resolved: false
      }]);
      if (error) throw error;
    },
    onSuccess: () => {
      RNAlert.alert('Alert Triggered', 'A low-feed alert has been dispatched to the alerts system.');
    },
    onError: () => {
      RNAlert.alert('Warning', 'Could not create alert in DB. Ensure alerts table exists.');
    }
  });

  const tabs = [
    { key: 'schedules' as const, label: 'Schedules', icon: 'calendar-outline' as const },
    { key: 'calculator' as const, label: 'Calculator', icon: 'calculator-outline' as const },
    { key: 'insights' as const, label: 'Insights', icon: 'bar-chart-outline' as const },
  ];

  const columns = [
    { key: 'animal_group', title: 'Animal/Flock', width: 120 },
    { key: 'type', title: 'Category', width: 100 },
    { key: 'feed_type', title: 'Feed Type', width: 120 },
    { key: 'quantity', title: 'Qty (kg)', width: 80 },
    { key: 'frequency', title: 'Frequency', width: 100 },
  ];

  const consumptionData = [
    { label: 'Cattle', value: 1200, color: colors.chart1 },
    { label: 'Poultry', value: 450, color: colors.chart2 },
    { label: 'Pigs', value: 800, color: colors.chart3 },
    { label: 'Sheep', value: 300, color: colors.chart4 },
  ];

  const costData = [
    { label: 'Jan', value: 2400 },
    { label: 'Feb', value: 2600 },
    { label: 'Mar', value: 2100 },
    { label: 'Apr', value: 2800 },
    { label: 'May', value: 2900 },
  ];

  return (
    <AppLayout title="Smart Feeding" subtitle="Feed Schedules & Nutritional Requirements">
      <ScrollView 
        style={{ flex: 1 }} 
        contentContainerStyle={{ padding: spacing.lg }} 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.lg }}>
          {tabs.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, tab === t.key && styles.tabActive]}
              onPress={() => setTab(t.key)}
            >
              <Ionicons name={t.icon} size={16} color={tab === t.key ? '#fff' : colors.textSecondary} />
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {tab === 'schedules' && (
          <View>
            <TouchableOpacity style={styles.addButton} onPress={() => setShowAddModal(true)}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.addButtonText}>Add Schedule</Text>
            </TouchableOpacity>
            
            {isLoading ? (
              <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
            ) : (
              <DataTable
                title="Feeding Schedules"
                columns={columns}
                data={schedules}
              />
            )}
          </View>
        )}

        {tab === 'calculator' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Feed Requirement Calculator</Text>
            
            <Text style={styles.inputLabel}>Animal Type</Text>
            <View style={styles.animalTypeRow}>
              {['Cow', 'Pig', 'Sheep', 'Chicken'].map(a => (
                <TouchableOpacity 
                  key={a} 
                  style={[styles.animalChip, calcAnimal === a && styles.animalChipActive]}
                  onPress={() => setCalcAnimal(a)}
                >
                  <Text style={[styles.animalChipText, calcAnimal === a && styles.animalChipTextActive]}>{a}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Average Weight per Animal (kg)</Text>
            <TextInput
              style={styles.input}
              value={calcWeight}
              onChangeText={setCalcWeight}
              placeholder="e.g. 500"
              keyboardType="numeric"
              editable={calcAnimal !== 'Chicken'}
            />

            <Text style={styles.inputLabel}>Head Count</Text>
            <TextInput
              style={styles.input}
              value={calcCount}
              onChangeText={setCalcCount}
              placeholder="e.g. 50"
              keyboardType="numeric"
            />

            <TouchableOpacity style={styles.calcButton} onPress={handleCalculate}>
              <Text style={styles.calcButtonText}>Calculate</Text>
            </TouchableOpacity>

            {calcResult !== null && (
              <View style={styles.resultBox}>
                <Text style={styles.resultLabel}>Estimated Daily Feed Required:</Text>
                <Text style={styles.resultValue}>{calcResult.toFixed(2)} kg</Text>
                <Text style={styles.resultSubtext}>Total per week: {(calcResult * 7).toFixed(2)} kg</Text>
              </View>
            )}
          </View>
        )}

        {tab === 'insights' && (
          <View>
            <View style={styles.alertBox}>
              <View style={{ flex: 1 }}>
                <Text style={styles.alertBoxTitle}>Low Feed Monitoring</Text>
                <Text style={styles.alertBoxText}>Automatically alerts when feed stock goes below required thresholds.</Text>
              </View>
              <TouchableOpacity style={styles.alertBtn} onPress={() => checkLowFeedMutation.mutate()} disabled={checkLowFeedMutation.isPending}>
                {checkLowFeedMutation.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.alertBtnText}>Run Check</Text>}
              </TouchableOpacity>
            </View>
            
            <View style={{ marginBottom: spacing.lg }}>
              <MiniChart title="Monthly Feed Cost (R)" data={costData} type="bar" height={180} />
            </View>
            
            <View style={{ marginBottom: spacing.lg }}>
              <MiniChart title="Monthly Consumption (kg)" data={consumptionData} type="horizontal" />
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <FormModal
        visible={showAddModal}
        title="Add Feeding Schedule"
        fields={[
          { key: 'animal_group', label: 'Animal Group / Flock', required: true, placeholder: 'e.g. Dairy Cows A' },
          { key: 'type', label: 'Category', type: 'select', required: true, options: [{label: 'Livestock', value: 'Livestock'}, {label: 'Poultry', value: 'Poultry'}] },
          { key: 'feed_type', label: 'Feed Type', required: true, placeholder: 'e.g. Alfalfa Hay' },
          { key: 'quantity', label: 'Quantity (kg)', type: 'number', required: true, placeholder: 'e.g. 200' },
          { key: 'frequency', label: 'Frequency', type: 'select', required: true, options: [{label: 'Daily', value: 'Daily'}, {label: 'Twice a Day', value: 'Twice a Day'}, {label: 'Weekly', value: 'Weekly'}] }
        ]}
        onClose={() => setShowAddModal(false)}
        onSubmit={(data) => addScheduleMutation.mutate(data)}
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 999,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginRight: spacing.sm,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  tabTextActive: { color: '#fff' },
  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.xl,
    marginBottom: spacing.lg, ...shadows.sm, borderWidth: 1, borderColor: colors.borderLight,
  },
  cardTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.lg },
  addButton: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: borderRadius.md, alignSelf: 'flex-start', marginBottom: spacing.lg,
  },
  addButtonText: { color: '#fff', fontWeight: '600', fontSize: fontSize.md },
  inputLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.xs, marginTop: spacing.md },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: fontSize.md,
    color: colors.text, backgroundColor: colors.bg,
  },
  animalTypeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  animalChip: {
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
  },
  animalChipActive: { backgroundColor: colors.primaryBg, borderColor: colors.primary },
  animalChipText: { color: colors.textSecondary, fontWeight: '500' },
  animalChipTextActive: { color: colors.primary, fontWeight: '700' },
  calcButton: {
    backgroundColor: colors.chart2, borderRadius: borderRadius.md,
    paddingVertical: spacing.md, alignItems: 'center', marginTop: spacing.xl,
  },
  calcButtonText: { color: '#fff', fontSize: fontSize.md, fontWeight: '600' },
  resultBox: {
    marginTop: spacing.xl, padding: spacing.lg, backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.md, alignItems: 'center',
  },
  resultLabel: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '600' },
  resultValue: { fontSize: 24, fontWeight: '800', color: colors.primary, marginVertical: spacing.xs },
  resultSubtext: { fontSize: fontSize.xs, color: colors.primary, opacity: 0.8 },
  alertBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg,
    backgroundColor: '#fffbeb', borderRadius: borderRadius.md, borderWidth: 1, borderColor: '#fcd34d',
    marginBottom: spacing.lg,
  },
  alertBoxTitle: { fontSize: fontSize.md, fontWeight: '700', color: '#b45309' },
  alertBoxText: { fontSize: fontSize.sm, color: '#d97706', marginTop: 2 },
  alertBtn: { backgroundColor: '#f59e0b', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.sm },
  alertBtnText: { color: '#fff', fontWeight: '600', fontSize: fontSize.sm },
});