import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import KPICard from '../components/KPICard';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import MiniChart from '../components/MiniChart';
import FormModal from '../components/FormModal';
import PaginationControls from '../components/PaginationControls';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';
import { canSeeFinance } from '../lib/permissions';

const PAGE_SIZE = 50;

export default function FinancePage() {
  const [state] = useAppStore();
  if (canSeeFinance(state.currentUser?.role)) return <Finance />;
  return (
    <AppLayout title="Finance" subtitle="P&L, Cash Flow & Profitability">
      <View style={{ padding: spacing.lg }}>
        <Card title="Restricted">
          <EmptyState icon="lock-closed-outline" text="Only administrators, farm managers and accountants can see finance." />
        </Card>
      </View>
    </AppLayout>
  );
}

function Finance() {
  const [state] = useAppStore();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const loadData = async () => {
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('farm_id', state.currentFarm?.id)
        .order('transaction_date', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      setTransactions(data || []);
      setHasMore((data || []).length === PAGE_SIZE);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load finance data');
    }
  };

  useEffect(() => { loadData(); }, [page, state.currentFarm?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const income = transactions.filter(t => t.transaction_type === 'income');
  const expenses = transactions.filter(t => t.transaction_type === 'expense');
  const totalIncome = income.reduce((s, t) => s + (parseFloat(String(t.amount)) || 0), 0);
  const totalExpenses = expenses.reduce((s, t) => s + (parseFloat(String(t.amount)) || 0), 0);
  const netProfit = totalIncome - totalExpenses;
  const profitMargin = totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(1) : '0';

  const incomeByCategory = Object.entries(
    income.reduce((acc: Record<string, number>, t) => {
      const cat = (t.category || 'other').replace(/_/g, ' ');
      acc[cat] = (acc[cat] || 0) + (parseFloat(String(t.amount)) || 0);
      return acc;
    }, {})
  ).map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value: value as number }));

  const expenseByCategory = Object.entries(
    expenses.reduce((acc: Record<string, number>, t) => {
      const cat = (t.category || 'other').replace(/_/g, ' ');
      acc[cat] = (acc[cat] || 0) + (parseFloat(String(t.amount)) || 0);
      return acc;
    }, {})
  ).map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value: value as number }));

  const columns = [
    { key: 'transaction_date', title: 'Date', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '-'}</Text>
    )},
    { key: 'transaction_type', title: 'Type', width: 80, render: (v: string) => (
      <View style={[styles.typeBadge, { backgroundColor: v === 'income' ? colors.successBg : colors.errorBg }]}>
        <Ionicons name={v === 'income' ? 'arrow-down' : 'arrow-up'} size={12} color={v === 'income' ? colors.success : colors.error} />
        <Text style={{ fontSize: 11, fontWeight: '600', color: v === 'income' ? colors.success : colors.error, textTransform: 'capitalize' }}>{v}</Text>
      </View>
    )},
    { key: 'category', title: 'Category', width: 110, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.text, textTransform: 'capitalize' }}>{v?.replace(/_/g, ' ')}</Text>
    )},
    { key: 'description', title: 'Description', width: 200 },
    { key: 'amount', title: 'Amount', width: 100, render: (v: number, row: any) => (
      <Text style={{ fontSize: 12, fontWeight: '700', color: row.transaction_type === 'income' ? colors.success : colors.error }}>
        {row.transaction_type === 'income' ? '+' : '-'}R{parseFloat(String(v)).toLocaleString()}
      </Text>
    )},
    { key: 'status', title: 'Status', width: 100, render: (v: string) => <StatusBadge status={v} /> },
  ];

  const handleAddTransaction = async (data: Record<string, string>) => {
    const { error } = await supabase.from('transactions').insert({
      farm_id: state.currentFarm?.id,
      transaction_type: data.transaction_type,
      category: data.category,
      amount: parseFloat(data.amount) || 0,
      description: data.description,
      transaction_date: new Date().toISOString().split('T')[0],
      status: 'completed',
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowForm(false); loadData(); Alert.alert('Success', 'Transaction recorded'); }
  };

  return (
    <AppLayout title="Finance" subtitle="P&L, Cash Flow & Profitability">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* P&L Summary */}
        <View style={styles.plCard}>
          <Text style={styles.plTitle}>Profit & Loss Summary</Text>
          <View style={styles.plRow}>
            <View style={styles.plItem}>
              <Ionicons name="arrow-down-circle" size={24} color={colors.success} />
              <Text style={styles.plLabel}>Total Income</Text>
              <Text style={[styles.plValue, { color: colors.success }]}>R{totalIncome.toLocaleString()}</Text>
            </View>
            <View style={styles.plDivider} />
            <View style={styles.plItem}>
              <Ionicons name="arrow-up-circle" size={24} color={colors.error} />
              <Text style={styles.plLabel}>Total Expenses</Text>
              <Text style={[styles.plValue, { color: colors.error }]}>R{totalExpenses.toLocaleString()}</Text>
            </View>
            <View style={styles.plDivider} />
            <View style={styles.plItem}>
              <Ionicons name={netProfit >= 0 ? 'trending-up' : 'trending-down'} size={24} color={netProfit >= 0 ? colors.success : colors.error} />
              <Text style={styles.plLabel}>Net Profit</Text>
              <Text style={[styles.plValue, { color: netProfit >= 0 ? colors.success : colors.error }]}>
                R{Math.abs(netProfit).toLocaleString()}
              </Text>
            </View>
          </View>
          <View style={styles.marginBar}>
            <View style={styles.marginTrack}>
              <View style={[styles.marginFill, { width: `${Math.min(Math.max(parseFloat(profitMargin), 0), 100)}%` }]} />
            </View>
            <Text style={styles.marginText}>Profit Margin: {profitMargin}%</Text>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <KPICard title="Avg Transaction" value={`R${transactions.length > 0 ? ((totalIncome + totalExpenses) / transactions.length / 1000).toFixed(1) : 0}k`} icon="calculator-outline" iconColor="#8b5cf6" iconBg="#f5f3ff" />
          <KPICard title="Transactions" value={transactions.length} icon="receipt-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
        </View>

        {/* Charts */}
        <View style={{ gap: spacing.lg, marginVertical: spacing.md }}>
          <MiniChart title="Income by Source" data={incomeByCategory} type="horizontal" />
          <MiniChart title="Expense Breakdown" data={expenseByCategory} type="horizontal" />
        </View>

        <DataTable
          title={`Transactions (${transactions.length})`}
          columns={columns}
          data={transactions}
          actions={[{ label: 'Add Transaction', icon: 'add-circle-outline', onPress: () => setShowForm(true) }]}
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
        title="Record Transaction"
        fields={[
          { key: 'transaction_type', label: 'Type', type: 'select', required: true, options: [
            { label: 'Income', value: 'income' }, { label: 'Expense', value: 'expense' },
          ]},
          { key: 'category', label: 'Category', type: 'select', required: true, options: [
            { label: 'Livestock Sales', value: 'livestock_sales' },
            { label: 'Egg Sales', value: 'egg_sales' },
            { label: 'Crop Sales', value: 'crop_sales' },
            { label: 'Milk Sales', value: 'milk_sales' },
            { label: 'Poultry Sales', value: 'poultry_sales' },
            { label: 'Feed', value: 'feed' },
            { label: 'Labor', value: 'labor' },
            { label: 'Veterinary', value: 'veterinary' },
            { label: 'Fertilizer', value: 'fertilizer' },
            { label: 'Fuel', value: 'fuel' },
            { label: 'Equipment', value: 'equipment' },
            { label: 'Other', value: 'other' },
          ]},
          { key: 'amount', label: 'Amount (R)', type: 'number', required: true, placeholder: '0.00' },
          { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Transaction details...' },
        ]}
        onClose={() => setShowForm(false)}
        onSubmit={handleAddTransaction}
        submitLabel="Record"
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  plCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    ...shadows.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  plTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.lg },
  plRow: { flexDirection: 'row', alignItems: 'center' },
  plItem: { flex: 1, alignItems: 'center', gap: 4 },
  plLabel: { fontSize: fontSize.xs, color: colors.textTertiary },
  plValue: { fontSize: fontSize.xl, fontWeight: '800' },
  plDivider: { width: 1, height: 50, backgroundColor: colors.border },
  marginBar: { marginTop: spacing.lg },
  marginTrack: { height: 8, backgroundColor: colors.bg, borderRadius: 4, overflow: 'hidden' },
  marginFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  marginText: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },
  typeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
});
