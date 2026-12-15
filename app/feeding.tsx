import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import { Alert as RNAlert } from '../lib/alert';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import AppLayout from '../components/AppLayout';
import Button from '../components/Button';
import Card from '../components/Card';
import DataTable from '../components/DataTable';
import EmptyState from '../components/EmptyState';
import FilterChips from '../components/FilterChips';
import FormModal from '../components/FormModal';
import KPICard from '../components/KPICard';
import StatusBadge from '../components/StatusBadge';
import MiniChart from '../components/MiniChart';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';
import { refreshOpenAlerts } from '../lib/alerts';
import { canSeeFinance } from '../lib/permissions';
import { dateKey, sumBy } from '../lib/dashboard';

const LOW_FEED_TITLE = 'Low feed stock';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** How many times a schedule's quantity is fed in a week. */
const FEEDS_PER_WEEK: Record<string, number> = { 'Daily': 7, 'Twice a Day': 14, 'Weekly': 1 };
const weeklyKg = (s: any) => (Number(s.quantity) || 0) * (FEEDS_PER_WEEK[s.frequency] ?? 7);
const isLow = (item: any) => item.status === 'low_stock' || (!!item.reorder_level && item.quantity <= item.reorder_level);

const calcAnimals = [
  { key: 'Cow', label: 'Cow' },
  { key: 'Pig', label: 'Pig' },
  { key: 'Sheep', label: 'Sheep' },
  { key: 'Chicken', label: 'Chicken' },
] as const;
type CalcAnimal = (typeof calcAnimals)[number]['key'];

export default function FeedingPage() {
  const [state] = useAppStore();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'schedules' | 'calculator' | 'insights'>('schedules');
  const [showAddModal, setShowAddModal] = useState(false);

  // Calculator State
  const [calcAnimal, setCalcAnimal] = useState<CalcAnimal>('Cow');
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

  // Feed bought in the last six months, from Finance: only for people who may see it.
  const seesMoney = canSeeFinance(state.currentUser?.role);
  const { data: feedCosts } = useQuery({
    queryKey: ['feed-costs', state.currentFarm?.id],
    queryFn: async () => {
      const today = new Date();
      const { data, error } = await supabase
        .from('transactions')
        .select('amount, transaction_date')
        .eq('farm_id', state.currentFarm?.id)
        .eq('transaction_type', 'expense')
        .eq('category', 'feed')
        .gte('transaction_date', dateKey(new Date(today.getFullYear(), today.getMonth() - 5, 1)));
      if (error) throw error;
      return Array.from({ length: 6 }, (_, i) => {
        const month = new Date(today.getFullYear(), today.getMonth() - 5 + i, 1);
        const key = dateKey(month).slice(0, 7);
        return {
          label: MONTHS[month.getMonth()],
          value: (data || [])
            .filter(t => t.transaction_date?.startsWith(key))
            .reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
        };
      });
    },
    enabled: seesMoney && !!state.currentFarm?.id,
  });

  const { data: feedStock, refetch: refetchStock } = useQuery({
    queryKey: ['feed-stock', state.currentFarm?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('inventory')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .eq('category', 'feed')
        .order('item_name');
      if (error) throw error;
      return data || [];
    },
    enabled: !!state.currentFarm?.id,
  });
  const lowFeed = feedStock?.filter(isLow) ?? [];

  const checkLowFeedMutation = useMutation({
    mutationFn: async (): Promise<{ title: string; message: string }> => {
      const { data: stock, error: stockError } = await refetchStock();
      if (stockError) throw stockError;
      if (!stock?.length) {
        return { title: 'No feed in Inventory', message: 'Add your feed items in Inventory with a reorder level first.' };
      }
      const low = stock.filter(isLow);
      if (low.length === 0) {
        return { title: 'Feed stock is fine', message: 'No feed item is at or below its reorder level.' };
      }
      const message = low.map(i => `${i.item_name}: ${i.quantity} ${i.unit || ''}`.trim()).join(', ');
      const { data: existing, error: existingError } = await supabase
        .from('alerts')
        .select('id')
        .eq('farm_id', state.currentFarm?.id)
        .eq('title', LOW_FEED_TITLE)
        .eq('is_resolved', false)
        .limit(1);
      if (existingError) throw existingError;
      const alert = { message: `At or below the reorder level: ${message}.`, severity: 'high' };
      const { error } = existing?.length
        ? await supabase.from('alerts').update(alert).eq('id', existing[0].id)
        : await supabase.from('alerts').insert([{
            ...alert,
            farm_id: state.currentFarm?.id,
            title: LOW_FEED_TITLE,
            alert_type: 'inventory',
            is_resolved: false,
          }]);
      if (error) throw error;
      void refreshOpenAlerts(queryClient);
      return { title: LOW_FEED_TITLE, message: `${message}. This is now in your Alerts.` };
    },
    onSuccess: ({ title, message }) => RNAlert.alert(title, message),
    onError: (err: any) => RNAlert.alert('Could not check the stock', err.message || 'Please try again.'),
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

  const weeklyByGroup = sumBy(schedules, s => s.animal_group, weeklyKg);
  const weeklyTotal = schedules.reduce((sum, s) => sum + weeklyKg(s), 0);
  const costThisMonth = feedCosts?.[feedCosts.length - 1]?.value;

  return (
    <AppLayout title="Smart Feeding" subtitle="Feed Schedules & Nutritional Requirements">
      <ScrollView 
        style={{ flex: 1 }} 
        contentContainerStyle={{ padding: spacing.lg }} 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Feeding Schedules" value={schedules.length} icon="calendar-outline" iconColor="#059669" iconBg="#ecfdf5" />
          <KPICard title="Planned per Week" value={`${Math.round(weeklyTotal).toLocaleString()} kg`} icon="nutrition-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Feed Items Low" value={feedStock ? lowFeed.length : '–'} icon="alert-circle-outline" iconColor="#ef4444" iconBg="#fef2f2" />
          {seesMoney ? (
            <KPICard title="Feed Cost This Month" value={costThisMonth === undefined ? '–' : `R${Math.round(costThisMonth).toLocaleString()}`} icon="cash-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
          ) : (
            <KPICard title="Feed Items" value={feedStock?.length ?? '–'} icon="cube-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
          )}
        </View>

        <FilterChips options={tabs} value={tab} onChange={setTab} style={styles.tabs} />

        {tab === 'schedules' && (
          <View>
            {isLoading ? (
              <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
            ) : (
              <DataTable
                title={`Feeding Schedules (${schedules.length})`}
                columns={columns}
                data={schedules}
                actions={[{ label: 'Add Schedule', icon: 'add-circle-outline', onPress: () => setShowAddModal(true) }]}
              />
            )}
          </View>
        )}

        {tab === 'calculator' && (
          <Card title="Feed Requirement Calculator">
            <Text style={[styles.inputLabel, { marginTop: 0 }]}>Animal Type</Text>
            <FilterChips options={calcAnimals} value={calcAnimal} onChange={setCalcAnimal} />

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

            <Button label="Calculate" icon="calculator-outline" onPress={handleCalculate} style={styles.calcButton} />

            {calcResult !== null && (
              <View style={styles.resultBox}>
                <Text style={styles.resultLabel}>Estimated Daily Feed Required:</Text>
                <Text style={styles.resultValue}>{calcResult.toFixed(2)} kg</Text>
                <Text style={styles.resultSubtext}>Total per week: {(calcResult * 7).toFixed(2)} kg</Text>
              </View>
            )}
          </Card>
        )}

        {tab === 'insights' && (
          <View>
            <Card
              title={`Feed in Stock (${feedStock?.length ?? 0})`}
              subtitle="From Inventory. The check adds an alert when an item is at or below its reorder level."
              action={{ label: 'Run Check', icon: 'search-outline', onPress: () => { if (!checkLowFeedMutation.isPending) checkLowFeedMutation.mutate(); } }}
            >
              {!feedStock?.length ? (
                <EmptyState text="No feed items in Inventory yet" />
              ) : (
                feedStock.map(item => (
                  <View key={item.id} style={styles.stockRow}>
                    <Text style={styles.stockName}>{item.item_name}</Text>
                    <Text style={styles.stockQty}>{Number(item.quantity).toLocaleString()} {item.unit}</Text>
                    <View><StatusBadge status={isLow(item) ? 'low_stock' : 'in_stock'} /></View>
                  </View>
                ))
              )}
            </Card>

            {seesMoney && (
              <View style={{ marginBottom: spacing.lg }}>
                <MiniChart title="Feed Cost, Last 6 Months (R)" data={feedCosts ?? []} type="bar" height={180} />
              </View>
            )}

            <View style={{ marginBottom: spacing.lg }}>
              <MiniChart title="Planned Feed per Week (kg)" data={weeklyByGroup} type="horizontal" />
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
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  tabs: { marginTop: spacing.xs, marginBottom: spacing.lg },
  inputLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.sm, marginTop: spacing.lg },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: fontSize.md,
    color: colors.text, backgroundColor: colors.bg,
  },
  calcButton: { marginTop: spacing.lg },
  resultBox: {
    marginTop: spacing.xl, padding: spacing.lg, backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.md, alignItems: 'center',
  },
  resultLabel: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '600' },
  resultValue: { fontSize: 24, fontWeight: '800', color: colors.primary, marginVertical: spacing.xs },
  resultSubtext: { fontSize: fontSize.xs, color: colors.primary, opacity: 0.8 },
  stockRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  stockName: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  stockQty: { fontSize: fontSize.sm, color: colors.textSecondary },
});