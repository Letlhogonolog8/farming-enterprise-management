import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import AppLayout from '../components/AppLayout';
import MiniChart from '../components/MiniChart';
import KPICard from '../components/KPICard';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

export default function ReportsPage() {
  const [state] = useAppStore();
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [data, setData] = useState<any>({
    livestock: 0, poultry: 0, crops: 0, revenue: 0, expenses: 0, customers: 0,
    transactions: [], alerts: 0, workflows: 0,
  });

  const loadData = async () => {
    try {
      const [lRes, pRes, cRes, summaryRes, tRes, aRes, wRes, custRes] = await Promise.all([
        supabase.from('livestock').select('*', { count: 'exact', head: true }).eq('farm_id', state.currentFarm?.id),
        supabase.from('poultry_flocks').select('current_count').eq('farm_id', state.currentFarm?.id),
        supabase.from('crops').select('*', { count: 'exact', head: true }).eq('farm_id', state.currentFarm?.id).eq('status', 'active'),
        supabase.rpc('get_farm_summary', { p_farm_id: state.currentFarm?.id }),
        supabase.from('transactions').select('amount, transaction_type, category').eq('farm_id', state.currentFarm?.id).limit(500),
        supabase.from('alerts').select('*', { count: 'exact', head: true }).eq('farm_id', state.currentFarm?.id).eq('is_resolved', false),
        supabase.from('workflows').select('*', { count: 'exact', head: true }).eq('farm_id', state.currentFarm?.id).eq('status', 'pending'),
        supabase.from('customers').select('*', { count: 'exact', head: true }).eq('org_id', state.currentOrg?.id),
      ]);

      const transactions = tRes.data || [];
      const revenue = Number(summaryRes.data?.revenue ?? transactions
        .filter((t: any) => t.transaction_type === 'income')
        .reduce((s: number, t: any) => s + (parseFloat(String(t.amount)) || 0), 0));
      const expenses = Number(summaryRes.data?.expenses ?? transactions
        .filter((t: any) => t.transaction_type === 'expense')
        .reduce((s: number, t: any) => s + (parseFloat(String(t.amount)) || 0), 0));
      const totalPoultry = (pRes.data || []).reduce((s: number, f: any) => s + (f.current_count || 0), 0);

      setData({
        livestock: lRes.count || 0,
        poultry: totalPoultry,
        crops: cRes.count || 0,
        revenue,
        expenses,
        transactions,
        alerts: aRes.count || 0,
        workflows: wRes.count || 0,
        customers: custRes.count || 0,
      });
    } catch {
    }
  };

  useEffect(() => { loadData(); }, [state.currentFarm?.id, state.currentOrg?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const exportReport = async () => {
    setExporting(true);
    try {
      const net = data.revenue - data.expenses;
      const margin = data.revenue > 0 ? ((net / data.revenue) * 100).toFixed(1) : '0';
      const now = new Date().toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' });

      const txRows = data.transactions.slice(0, 50).map((t: any) =>
        `<tr>
          <td>${t.transaction_date || '-'}</td>
          <td style="text-transform:capitalize">${(t.transaction_type || '').replace('_', ' ')}</td>
          <td style="text-transform:capitalize">${(t.category || '-').replace(/_/g, ' ')}</td>
          <td style="text-align:right;color:${t.transaction_type === 'income' ? '#059669' : '#ef4444'}">
            ${t.transaction_type === 'income' ? '+' : '-'}R${parseFloat(String(t.amount || 0)).toLocaleString()}
          </td>
        </tr>`
      ).join('');

      const html = `
        <!DOCTYPE html><html><head><meta charset="utf-8"/>
        <style>
          body{font-family:Arial,sans-serif;color:#1e293b;padding:32px;font-size:13px}
          h1{color:#059669;font-size:24px;margin-bottom:4px}
          .sub{color:#64748b;font-size:12px;margin-bottom:24px}
          .grid{display:flex;gap:16px;margin-bottom:24px;flex-wrap:wrap}
          .card{flex:1;min-width:120px;border:1px solid #e2e8f0;border-radius:8px;padding:16px;text-align:center}
          .card-val{font-size:22px;font-weight:800;color:#059669}
          .card-label{font-size:11px;color:#64748b;margin-top:4px}
          table{width:100%;border-collapse:collapse;margin-top:16px}
          th{background:#f8fafc;text-align:left;padding:8px 10px;font-size:11px;color:#64748b;border-bottom:2px solid #e2e8f0;text-transform:uppercase}
          td{padding:8px 10px;border-bottom:1px solid #f1f5f9;font-size:12px}
          tr:nth-child(even){background:#fafbfc}
          .section{font-size:14px;font-weight:700;color:#1e293b;margin:24px 0 8px}
          .footer{margin-top:40px;color:#94a3b8;font-size:10px;border-top:1px solid #e2e8f0;padding-top:12px}
        </style></head><body>
        <h1>AgriFarm Enterprise Suite</h1>
        <div class="sub">Executive Report &mdash; ${state.currentFarm?.name || 'All Farms'} &mdash; Generated ${now}</div>

        <div class="section">Financial Summary</div>
        <div class="grid">
          <div class="card"><div class="card-val">R${(data.revenue / 1000).toFixed(1)}k</div><div class="card-label">Revenue</div></div>
          <div class="card"><div class="card-val" style="color:#ef4444">R${(data.expenses / 1000).toFixed(1)}k</div><div class="card-label">Expenses</div></div>
          <div class="card"><div class="card-val" style="color:${net >= 0 ? '#059669' : '#ef4444'}">R${(net / 1000).toFixed(1)}k</div><div class="card-label">Net Profit</div></div>
          <div class="card"><div class="card-val">${margin}%</div><div class="card-label">Margin</div></div>
        </div>

        <div class="section">Farm Overview</div>
        <div class="grid">
          <div class="card"><div class="card-val">${data.livestock}</div><div class="card-label">Livestock</div></div>
          <div class="card"><div class="card-val">${data.poultry}</div><div class="card-label">Poultry Birds</div></div>
          <div class="card"><div class="card-val">${data.crops}</div><div class="card-label">Active Crops</div></div>
          <div class="card"><div class="card-val">${data.customers}</div><div class="card-label">Customers</div></div>
          <div class="card"><div class="card-val">${data.alerts}</div><div class="card-label">Open Alerts</div></div>
          <div class="card"><div class="card-val">${data.workflows}</div><div class="card-label">Pending Tasks</div></div>
        </div>

        <div class="section">Recent Transactions (last 50)</div>
        <table>
          <thead><tr><th>Date</th><th>Type</th><th>Category</th><th style="text-align:right">Amount</th></tr></thead>
          <tbody>${txRows || '<tr><td colspan="4" style="text-align:center;color:#94a3b8">No transactions</td></tr>'}</tbody>
        </table>

        <div class="footer">Confidential &mdash; AgriFarm Enterprise Suite &mdash; ${now}</div>
        </body></html>`;

      const { uri } = await Print.printToFileAsync({ html, base64: false });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Export Farm Report' });
      } else {
        Alert.alert('Saved', `Report saved to: ${uri}`);
      }
    } catch (e: any) {
      Alert.alert('Export Failed', e.message || 'Could not generate report');
    } finally {
      setExporting(false);
    }
  };

  const revenueBySource = Object.entries(
    data.transactions.filter((t: any) => t.transaction_type === 'income')
      .reduce((acc: Record<string, number>, t: any) => {
        const cat = (t.category || 'other').replace(/_/g, ' ');
        acc[cat] = (acc[cat] || 0) + (parseFloat(String(t.amount)) || 0);
        return acc;
      }, {})
  ).map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value: value as number }));

  const expenseByCategory = Object.entries(
    data.transactions.filter((t: any) => t.transaction_type === 'expense')
      .reduce((acc: Record<string, number>, t: any) => {
        const cat = (t.category || 'other').replace(/_/g, ' ');
        acc[cat] = (acc[cat] || 0) + (parseFloat(String(t.amount)) || 0);
        return acc;
      }, {})
  ).map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value: value as number }));

  const enterpriseOverview = [
    { label: 'Livestock', value: data.livestock },
    { label: 'Poultry', value: Math.round(data.poultry / 100) },
    { label: 'Crops', value: data.crops },
    { label: 'Customers', value: data.customers },
  ];

  const reportCards = [
    { title: 'Livestock Health Report', desc: 'Animal health status, treatments, and vaccination records', icon: 'medkit' as const, color: colors.chart1 },
    { title: 'Poultry Production Report', desc: 'Egg production, mortality rates, and feed conversion', icon: 'egg' as const, color: colors.chart3 },
    { title: 'Crop Yield Analysis', desc: 'Growth stages, yield estimates, and harvest predictions', icon: 'leaf' as const, color: colors.chart2 },
    { title: 'Financial Summary', desc: 'P&L statement, cash flow, and profitability analysis', icon: 'wallet' as const, color: colors.chart4 },
    { title: 'Inventory Valuation', desc: 'Stock levels, reorder alerts, and supply chain metrics', icon: 'cube' as const, color: colors.chart5 },
    { title: 'Sales Performance', desc: 'Revenue trends, customer analysis, and order pipeline', icon: 'trending-up' as const, color: colors.chart6 },
  ];

  return (
    <AppLayout title="Reports" subtitle="Analytics & Business Intelligence">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Executive Summary */}
        <View style={styles.execCard}>
          <View style={styles.execHeader}>
            <Ionicons name="analytics" size={22} color={colors.primary} />
            <Text style={styles.execTitle}>Executive Summary</Text>
          </View>
          <TouchableOpacity style={styles.exportBtn} onPress={exportReport} disabled={exporting}>
            {exporting
              ? <ActivityIndicator size="small" color="#fff" />
              : <><Ionicons name="download-outline" size={16} color="#fff" /><Text style={styles.exportBtnText}>Export PDF</Text></>
            }
          </TouchableOpacity>
          <View style={styles.execGrid}>
            <View style={styles.execItem}>
              <Text style={styles.execValue}>R{(data.revenue / 1000).toFixed(1)}k</Text>
              <Text style={styles.execLabel}>Revenue</Text>
            </View>
            <View style={styles.execItem}>
              <Text style={[styles.execValue, { color: colors.error }]}>R{(data.expenses / 1000).toFixed(1)}k</Text>
              <Text style={styles.execLabel}>Expenses</Text>
            </View>
            <View style={styles.execItem}>
              <Text style={[styles.execValue, { color: data.revenue - data.expenses >= 0 ? colors.success : colors.error }]}>
                R{((data.revenue - data.expenses) / 1000).toFixed(1)}k
              </Text>
              <Text style={styles.execLabel}>Net Profit</Text>
            </View>
            <View style={styles.execItem}>
              <Text style={styles.execValue}>{data.revenue > 0 ? (((data.revenue - data.expenses) / data.revenue) * 100).toFixed(0) : 0}%</Text>
              <Text style={styles.execLabel}>Margin</Text>
            </View>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <KPICard title="Active Alerts" value={data.alerts} icon="alert-circle-outline" iconColor="#ef4444" iconBg="#fef2f2" />
          <KPICard title="Pending Tasks" value={data.workflows} icon="time-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
        </View>

        {/* Charts */}
        <View style={{ gap: spacing.lg, marginVertical: spacing.md }}>
          <MiniChart title="Enterprise Overview" data={enterpriseOverview} type="bar" height={150} />
          <MiniChart title="Revenue by Source" data={revenueBySource} type="donut" />
          <MiniChart title="Expense Categories" data={expenseByCategory} type="horizontal" />
        </View>

        {/* Report Templates */}
        <View style={styles.reportsSection}>
          <Text style={styles.reportsTitle}>Report Templates</Text>
          <Text style={styles.reportsSubtitle}>Generate detailed reports for any module</Text>
          {reportCards.map((report, i) => (
            <TouchableOpacity key={i} style={styles.reportCard}>
              <View style={[styles.reportIcon, { backgroundColor: report.color + '15' }]}>
                <Ionicons name={report.icon} size={22} color={report.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportTitle}>{report.title}</Text>
                <Text style={styles.reportDesc}>{report.desc}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  execCard: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.xl,
    marginBottom: spacing.lg, ...shadows.md, borderWidth: 1, borderColor: colors.borderLight,
  },
  execHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  exportBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: colors.primary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: borderRadius.md, marginBottom: spacing.lg,
  },
  exportBtnText: { color: '#fff', fontSize: fontSize.sm, fontWeight: '600' },
  execTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  execGrid: { flexDirection: 'row' },
  execItem: { flex: 1, alignItems: 'center' },
  execValue: { fontSize: fontSize.xl, fontWeight: '800', color: colors.text },
  execLabel: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
  reportsSection: {
    backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.xl,
    ...shadows.sm, borderWidth: 1, borderColor: colors.borderLight,
  },
  reportsTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  reportsSubtitle: { fontSize: fontSize.sm, color: colors.textTertiary, marginBottom: spacing.lg },
  reportCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  reportIcon: { width: 44, height: 44, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  reportTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  reportDesc: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 2 },
});
