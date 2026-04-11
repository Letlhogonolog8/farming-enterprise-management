import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AppLayout from '../components/AppLayout';
import KPICard from '../components/KPICard';
import MiniChart from '../components/MiniChart';
import AlertCard from '../components/AlertCard';
import StatusBadge from '../components/StatusBadge';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

export default function Dashboard() {
  const [state] = useAppStore();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [stats, setStats] = useState({
    livestock: 0, poultry: 0, crops: 0, revenue: 0, expenses: 0, alerts: 0,
  });

  const loadData = async () => {
    try {
      const [livestockRes, poultryRes, cropsRes, summaryRes, alertsRes, workflowsRes] = await Promise.all([
        supabase.from('livestock').select('*', { count: 'exact', head: true }).eq('farm_id', state.currentFarm?.id),
        supabase.from('poultry_flocks').select('current_count').eq('farm_id', state.currentFarm?.id),
        supabase.from('crops').select('*', { count: 'exact', head: true }).eq('farm_id', state.currentFarm?.id).eq('status', 'active'),
        supabase.rpc('get_farm_summary', { p_farm_id: state.currentFarm?.id }),
        supabase.from('alerts').select('*').eq('farm_id', state.currentFarm?.id).eq('is_resolved', false).order('created_at', { ascending: false }).limit(5),
        supabase.from('workflows').select('*').eq('farm_id', state.currentFarm?.id).order('created_at', { ascending: false }).limit(5),
      ]);

      const totalPoultry = (poultryRes.data || []).reduce((s: number, f: any) => s + (f.current_count || 0), 0);
      let revenue = Number(summaryRes.data?.revenue || 0);
      let expenses = Number(summaryRes.data?.expenses || 0);

      if (summaryRes.error) {
        const { data: fallbackTransactions } = await supabase
          .from('transactions')
          .select('amount, transaction_type')
          .eq('farm_id', state.currentFarm?.id)
          .limit(500);
        const transactions = fallbackTransactions || [];

        revenue = transactions
          .filter((t: any) => t.transaction_type === 'income')
          .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
        expenses = transactions
          .filter((t: any) => t.transaction_type === 'expense')
          .reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);
      }

      setStats({
        livestock: livestockRes.count || 0,
        poultry: totalPoultry,
        crops: cropsRes.count || 0,
        revenue,
        expenses,
        alerts: (alertsRes.data || []).length,
      });
      setAlerts(alertsRes.data || []);
      setWorkflows(workflowsRes.data || []);
    } catch {
    }
  };

  useEffect(() => { loadData(); }, [state.currentFarm?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const revenueData = [
    { label: 'Mon', value: 4200 },
    { label: 'Tue', value: 3800 },
    { label: 'Wed', value: 5100 },
    { label: 'Thu', value: 4600 },
    { label: 'Fri', value: 6200 },
    { label: 'Sat', value: 5800 },
    { label: 'Sun', value: 3200 },
  ];

  const expenseBreakdown = [
    { label: 'Feed', value: 10700, color: colors.chart1 },
    { label: 'Labor', value: 8400, color: colors.chart2 },
    { label: 'Vet', value: 1850, color: colors.chart3 },
    { label: 'Fertilizer', value: 3200, color: colors.chart4 },
    { label: 'Fuel', value: 2100, color: colors.chart5 },
  ];

  const enterpriseMix = [
    { label: 'Cattle', value: 5, color: colors.chart1 },
    { label: 'Sheep', value: 3, color: colors.chart2 },
    { label: 'Goats', value: 2, color: colors.chart3 },
    { label: 'Pigs', value: 2, color: colors.chart4 },
  ];

  return (
    <AppLayout title="Dashboard" subtitle="Enterprise Overview">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Welcome Banner */}
        <View style={styles.welcomeBanner}>
          <View style={styles.welcomeContent}>
            <Text style={styles.welcomeTitle}>Good afternoon, {state.currentUser?.name?.split(' ')[0]}</Text>
            <Text style={styles.welcomeSubtitle}>
              {state.currentFarm?.name} | {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </Text>
          </View>
          <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/ai-scanner' as any)}>
            <Ionicons name="scan" size={20} color="#fff" />
            <Text style={styles.quickActionText}>AI Scan</Text>
          </TouchableOpacity>
        </View>

        {/* KPI Grid */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            <KPICard
              title="Total Livestock"
              value={stats.livestock}
              change="+3"
              changeType="up"
              icon="paw-outline"
              iconColor="#059669"
              iconBg="#ecfdf5"
              subtitle="Across all species"
            />
            <KPICard
              title="Total Poultry"
              value={stats.poultry.toLocaleString()}
              change="-2.1%"
              changeType="down"
              icon="egg-outline"
              iconColor="#f59e0b"
              iconBg="#fffbeb"
              subtitle="6 active flocks"
            />
          </View>
          <View style={styles.kpiRow}>
            <KPICard
              title="Active Crops"
              value={stats.crops}
              change="+1"
              changeType="up"
              icon="leaf-outline"
              iconColor="#3b82f6"
              iconBg="#eff6ff"
              subtitle="780 hectares"
            />
            <KPICard
              title="Revenue (MTD)"
              value={`R${(stats.revenue / 1000).toFixed(1)}k`}
              change="+12.5%"
              changeType="up"
              icon="trending-up-outline"
              iconColor="#10b981"
              iconBg="#ecfdf5"
              subtitle="vs last month"
            />
          </View>
          <View style={styles.kpiRow}>
            <KPICard
              title="Expenses (MTD)"
              value={`R${(stats.expenses / 1000).toFixed(1)}k`}
              change="+5.2%"
              changeType="down"
              icon="card-outline"
              iconColor="#ef4444"
              iconBg="#fef2f2"
              subtitle="vs last month"
            />
            <KPICard
              title="Active Alerts"
              value={stats.alerts}
              change="2 critical"
              changeType="down"
              icon="alert-circle-outline"
              iconColor="#ef4444"
              iconBg="#fef2f2"
              subtitle="Needs attention"
            />
          </View>
        </View>

        {/* Charts Row */}
        <View style={styles.chartsSection}>
          <MiniChart title="Weekly Revenue Trend" data={revenueData} type="bar" height={160} />
          <MiniChart title="Expense Breakdown" data={expenseBreakdown} type="horizontal" />
          <MiniChart title="Livestock Mix" data={enterpriseMix} type="donut" />
        </View>

        {/* Recent Alerts */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="alert-circle" size={20} color={colors.error} />
              <Text style={styles.sectionTitle}>Active Alerts</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/alerts' as any)}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          {alerts.map((alert, i) => (
            <AlertCard
              key={alert.id || i}
              severity={alert.severity}
              title={alert.title}
              message={alert.message}
              type={alert.alert_type}
              time="Just now"
              onPress={() => router.push('/alerts' as any)}
            />
          ))}
          {alerts.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="checkmark-circle" size={32} color={colors.success} />
              <Text style={styles.emptyText}>No active alerts</Text>
            </View>
          )}
        </View>

        {/* Pending Workflows */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="git-branch" size={20} color={colors.info} />
              <Text style={styles.sectionTitle}>Pending Workflows</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/workflows' as any)}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          {workflows.map((wf, i) => (
            <TouchableOpacity key={wf.id || i} style={styles.workflowCard} onPress={() => router.push('/workflows' as any)}>
              <View style={styles.wfLeft}>
                <View style={styles.wfIconWrap}>
                  <Ionicons
                    name={wf.workflow_type === 'purchase_order' ? 'cart' : wf.workflow_type === 'vaccination' ? 'medkit' : 'construct'}
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.wfTitle}>{wf.title}</Text>
                  <Text style={styles.wfDesc} numberOfLines={1}>{wf.description}</Text>
                </View>
              </View>
              <View style={styles.wfRight}>
                <StatusBadge status={wf.status} />
                <StatusBadge status={wf.priority} />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Quick Actions Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickGrid}>
            {[
              { icon: 'add-circle-outline' as const, label: 'Add Animal', route: '/livestock', color: colors.chart1 },
              { icon: 'scan-outline' as const, label: 'AI Scan', route: '/ai-scanner', color: colors.chart2 },
              { icon: 'receipt-outline' as const, label: 'New Sale', route: '/sales', color: colors.chart3 },
              { icon: 'cube-outline' as const, label: 'Stock Check', route: '/inventory', color: colors.chart4 },
              { icon: 'bar-chart-outline' as const, label: 'Reports', route: '/reports', color: colors.chart5 },
              { icon: 'settings-outline' as const, label: 'Settings', route: '/settings', color: colors.chart6 },
            ].map((item, i) => (
              <TouchableOpacity key={i} style={styles.quickItem} onPress={() => router.push(item.route as any)}>
                <View style={[styles.quickItemIcon, { backgroundColor: item.color + '15' }]}>
                  <Ionicons name={item.icon} size={24} color={item.color} />
                </View>
                <Text style={styles.quickItemLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { padding: spacing.lg },
  welcomeBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  welcomeContent: { flex: 1 },
  welcomeTitle: { fontSize: fontSize.xl, fontWeight: '700', color: '#fff' },
  welcomeSubtitle: { fontSize: fontSize.sm, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  quickAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  quickActionText: { color: '#fff', fontWeight: '600', fontSize: fontSize.sm },
  kpiGrid: { gap: spacing.md, marginBottom: spacing.lg },
  kpiRow: { flexDirection: 'row', gap: spacing.md },
  chartsSection: { gap: spacing.lg, marginBottom: spacing.lg },
  section: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadows.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  viewAll: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '600' },
  workflowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  wfLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  wfIconWrap: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wfTitle: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  wfDesc: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 1 },
  wfRight: { flexDirection: 'row', gap: spacing.xs },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md },
  quickItem: {
    width: '30%',
    alignItems: 'center',
    gap: spacing.sm,
  },
  quickItemIcon: {
    width: 52,
    height: 52,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickItemLabel: { fontSize: fontSize.xs, color: colors.textSecondary, fontWeight: '500', textAlign: 'center' },
  emptyState: { alignItems: 'center', padding: spacing.xl, gap: spacing.sm },
  emptyText: { fontSize: fontSize.sm, color: colors.textTertiary },
});
