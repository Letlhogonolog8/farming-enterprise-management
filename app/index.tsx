import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import AlertCard from '../components/AlertCard';
import AppLayout from '../components/AppLayout';
import Card from '../components/Card';
import CropReportRow from '../components/CropReportRow';
import EmptyState from '../components/EmptyState';
import KPICard from '../components/KPICard';
import LanguagePicker from '../components/LanguagePicker';
import MiniChart from '../components/MiniChart';
import StatusBadge from '../components/StatusBadge';
import { colors, borderRadius, spacing, fontSize } from '../lib/theme';
import { timeAgo } from '../lib/agrivoice';
import { loadDashboard, type DashboardData } from '../lib/dashboard';
import { useLanguage, useLanguageSupport } from '../lib/language';
import { canAccessRoute, canSeeFinance } from '../lib/permissions';
import { useAppStore } from '../lib/store';

const COULD_NOT_LOAD = 'Could not load this. Pull down to try again.';

const rand = (amount: number) =>
  Math.abs(amount) >= 1000 ? `R${(amount / 1000).toFixed(1)}k` : `R${Math.round(amount)}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

const quickActions = [
  { icon: 'paw-outline', label: 'Livestock', route: '/livestock', color: colors.chart1 },
  { icon: 'leaf-outline', label: 'Crops', route: '/crops', color: colors.chart2 },
  { icon: 'receipt-outline', label: 'Sales', route: '/sales', color: colors.chart3 },
  { icon: 'cube-outline', label: 'Stock Check', route: '/inventory', color: colors.chart4 },
  { icon: 'wallet-outline', label: 'Finance', route: '/finance', color: colors.chart5 },
  { icon: 'bar-chart-outline', label: 'Reports', route: '/reports', color: colors.chart6 },
] as const;

export default function Dashboard() {
  const [state] = useAppStore();
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [language, setLanguage] = useLanguage();
  const support = useLanguageSupport();
  const farmId = state.currentFarm?.id;
  const seesMoney = canSeeFinance(state.currentUser?.role);
  const firstName = state.currentUser?.name?.split(' ')[0];
  const now = new Date();

  const load = useCallback(async () => {
    if (farmId) setData(await loadDashboard(farmId, seesMoney));
  }, [farmId, seesMoney]);

  // Every time the page is shown, so a check made on another page is counted when you come back.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const openCheck = (mode: 'maize' | 'livestock', report?: string) =>
    router.push({ pathname: '/ai-scanner', params: { mode, ...(report ? { report } : {}) } } as any);
  const open = (route: string) => router.push(route as any);

  const reports = data?.reportCounts;

  return (
    <AppLayout title="Dashboard" subtitle="Your Farm Today">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Welcome and AgriVoice */}
        <View style={styles.welcomeBanner}>
          <Text style={styles.welcomeTitle}>{greeting(now.getHours())}{firstName ? `, ${firstName}` : ''}</Text>
          <Text style={styles.welcomeSubtitle}>
            {state.currentFarm?.name} | {now.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </Text>
        </View>

        <Card title="AgriVoice" subtitle="Show or tell us the problem. AI suggests what it could be, and an expert can confirm.">
          <View style={styles.checkRow}>
            <CheckTile
              icon="scan"
              title="Check My Maize"
              text="Take photos of the problem"
              onPress={() => openCheck('maize')}
            />
            <CheckTile
              icon="mic"
              title="Check an Animal"
              text="Speak or type what you see"
              onPress={() => openCheck('livestock')}
            />
          </View>
          <LanguagePicker language={language} onChange={setLanguage} support={support} />
        </Card>

        <View style={styles.kpiRow}>
          <KPICard
            title="Maize Checks"
            value={reports?.total ?? '–'}
            icon="scan-outline"
            iconColor="#059669"
            iconBg="#ecfdf5"
            subtitle={reports ? `${reports.verified} confirmed by an officer` : undefined}
          />
          <KPICard
            title="With an Officer"
            value={reports?.awaitingExpert ?? '–'}
            icon="clipboard-outline"
            iconColor="#f59e0b"
            iconBg="#fffbeb"
            change={reports?.needsInfo ? `${reports.needsInfo} need your reply` : undefined}
            changeType="down"
            subtitle="Waiting for an answer"
          />
        </View>

        <Card
          title="Latest Maize Reports"
          style={styles.afterKpi}
          action={{ label: 'New Check', icon: 'add-circle-outline', onPress: () => openCheck('maize') }}
        >
          <Loaded data={data} part={data?.latestReports}>
            {(latest) => latest.length === 0
              ? <EmptyState text="No maize checks yet. Take a photo to start." />
              : latest.map((r) => <CropReportRow key={r.id} report={r} onPress={() => openCheck('maize', r.id)} />)}
          </Loaded>
        </Card>

        <Card
          title={`Open Alerts (${data?.alerts?.open ?? 0})`}
          action={{ label: 'View All', icon: 'notifications-outline', onPress: () => open('/alerts') }}
        >
          <Loaded data={data} part={data?.alerts}>
            {(alerts) => alerts.open === 0
              ? <EmptyState icon="checkmark-circle-outline" color={colors.success} text="No open alerts" />
              : alerts.latest.map((alert) => (
                  <AlertCard
                    key={alert.id}
                    severity={alert.severity}
                    title={alert.title}
                    message={alert.message}
                    type={alert.alert_type}
                    time={timeAgo(alert.created_at)}
                    onPress={() => open('/alerts')}
                  />
                ))}
          </Loaded>
        </Card>

        {/* Farm records */}
        <View style={styles.kpiRow}>
          <KPICard
            title="Livestock"
            value={data?.livestock?.total.toLocaleString() ?? '–'}
            icon="paw-outline"
            iconColor="#059669"
            iconBg="#ecfdf5"
            subtitle={data?.livestock ? `${data.livestock.underTreatment} under treatment` : undefined}
          />
          <KPICard
            title="Poultry"
            value={data?.poultry?.birds.toLocaleString() ?? '–'}
            icon="egg-outline"
            iconColor="#f59e0b"
            iconBg="#fffbeb"
            subtitle={data?.poultry ? plural(data.poultry.flocks, 'flock') : undefined}
          />
        </View>
        <View style={styles.kpiRow}>
          <KPICard
            title="Active Crops"
            value={data?.crops?.active ?? '–'}
            icon="leaf-outline"
            iconColor="#3b82f6"
            iconBg="#eff6ff"
            subtitle={data?.crops ? plural(data.crops.hectares, 'hectare') : undefined}
          />
          {seesMoney ? (
            <KPICard
              title="Income This Month"
              value={data?.money ? rand(data.money.income) : '–'}
              icon="trending-up-outline"
              iconColor="#10b981"
              iconBg="#ecfdf5"
              subtitle={data?.money ? `${rand(data.money.expenses)} in expenses` : undefined}
            />
          ) : (
            <KPICard
              title="Pending Tasks"
              value={data?.workflows?.pending ?? '–'}
              icon="time-outline"
              iconColor="#f59e0b"
              iconBg="#fffbeb"
              subtitle="Waiting for approval"
            />
          )}
        </View>

        {/* Charts, only where the farm has recorded something */}
        {seesMoney && !!data?.money?.incomeByDay.some((d) => d.value > 0) && (
          <View style={styles.chart}>
            <MiniChart title="Income, Last 7 Days (R)" data={data.money.incomeByDay} type="bar" height={160} />
          </View>
        )}
        {seesMoney && !!data?.money?.expensesByCategory.length && (
          <View style={styles.chart}>
            <MiniChart title="Expenses This Month (R)" data={data.money.expensesByCategory} type="horizontal" />
          </View>
        )}
        {!!data?.livestock?.byType.length && (
          <View style={styles.chart}>
            <MiniChart title="Livestock Mix" data={data.livestock.byType} type="donut" />
          </View>
        )}

        <Card
          title={`Pending Workflows (${data?.workflows?.pending ?? 0})`}
          style={styles.afterKpi}
          action={{ label: 'View All', icon: 'git-branch-outline', onPress: () => open('/workflows') }}
        >
          <Loaded data={data} part={data?.workflows}>
            {(workflows) => workflows.pending === 0
              ? <EmptyState icon="checkmark-circle-outline" color={colors.success} text="Nothing waiting for approval" />
              : workflows.latest.map((wf) => (
                  <TouchableOpacity key={wf.id} style={styles.workflow} onPress={() => open('/workflows')}>
                    <View style={styles.workflowIcon}>
                      <Ionicons
                        name={wf.workflow_type === 'purchase_order' ? 'cart' : wf.workflow_type === 'vaccination' ? 'medkit' : 'construct'}
                        size={18}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.workflowText}>
                      <Text style={styles.workflowTitle}>{wf.title}</Text>
                      {!!wf.description && <Text style={styles.workflowDesc} numberOfLines={1}>{wf.description}</Text>}
                    </View>
                    <View><StatusBadge status={wf.priority} /></View>
                  </TouchableOpacity>
                ))}
          </Loaded>
        </Card>

        <Card title="Farm Records">
          <View style={styles.quickGrid}>
            {quickActions.filter((item) => canAccessRoute(state.currentUser?.role, item.route)).map((item) => (
              <TouchableOpacity key={item.route} style={styles.quickItem} onPress={() => open(item.route)}>
                <View style={[styles.quickIcon, { backgroundColor: item.color + '15' }]}>
                  <Ionicons name={item.icon} size={24} color={item.color} />
                </View>
                <Text style={styles.quickLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

/** Shows a part of the dashboard once it is loaded, or says that it could not be. */
function Loaded<T>({ data, part, children }: {
  data: DashboardData | null;
  part: T | null | undefined;
  children: (part: T) => React.ReactNode;
}) {
  if (!data) return <EmptyState icon="hourglass-outline" text="Loading…" />;
  if (part === null || part === undefined) return <EmptyState icon="cloud-offline-outline" text={COULD_NOT_LOAD} />;
  return <>{children(part)}</>;
}

function CheckTile({ icon, title, text, onPress }: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.checkTile} onPress={onPress} accessibilityRole="button">
      <View style={styles.checkIcon}>
        <Ionicons name={icon} size={24} color="#fff" />
      </View>
      <Text style={styles.checkTitle}>{title}</Text>
      <Text style={styles.checkText}>{text}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { padding: spacing.lg },
  welcomeBanner: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  welcomeTitle: { fontSize: fontSize.xl, fontWeight: '700', color: '#fff' },
  welcomeSubtitle: { fontSize: fontSize.sm, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  checkRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  checkTile: {
    flex: 1,
    backgroundColor: colors.primaryBg,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
  },
  checkIcon: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  checkTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  checkText: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: 2 },
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  afterKpi: { marginTop: spacing.xs },
  chart: { marginTop: spacing.xs, marginBottom: spacing.md },
  workflow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  workflowIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workflowText: { flex: 1 },
  workflowTitle: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  workflowDesc: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg },
  quickItem: { width: '33.33%', alignItems: 'center', gap: spacing.sm },
  quickIcon: {
    width: 52,
    height: 52,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: fontSize.xs, color: colors.textSecondary, fontWeight: '500', textAlign: 'center' },
});
