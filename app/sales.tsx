import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Alert } from '../lib/alert';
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

export default function SalesPage() {
  const [state] = useAppStore();
  const [customers, setCustomers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [tab, setTab] = useState<'orders' | 'customers'>('orders');
  const [orderPage, setOrderPage] = useState(0);
  const [customerPage, setCustomerPage] = useState(0);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [hasMoreCustomers, setHasMoreCustomers] = useState(false);

  const loadData = async () => {
    try {
      const [custRes, ordRes] = await Promise.all([
        supabase.from('customers').select('*').eq('org_id', state.currentOrg?.id).order('name').range(customerPage * PAGE_SIZE, customerPage * PAGE_SIZE + PAGE_SIZE - 1),
        supabase.from('sales_orders').select('*').eq('farm_id', state.currentFarm?.id).order('created_at', { ascending: false }).range(orderPage * PAGE_SIZE, orderPage * PAGE_SIZE + PAGE_SIZE - 1),
      ]);
      if (custRes.error) throw custRes.error;
      if (ordRes.error) throw ordRes.error;
      setCustomers(custRes.data || []);
      setOrders(ordRes.data || []);
      setHasMoreCustomers((custRes.data || []).length === PAGE_SIZE);
      setHasMoreOrders((ordRes.data || []).length === PAGE_SIZE);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load sales data');
    }
  };

  useEffect(() => { loadData(); }, [customerPage, orderPage, state.currentOrg?.id, state.currentFarm?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const totalRevenue = orders.reduce((s, o) => s + (parseFloat(o.total) || 0), 0);
  const pendingOrders = orders.filter(o => o.status === 'pending').length;
  const paidOrders = orders.filter(o => o.payment_status === 'paid').length;

  const customerTypeData = [
    { label: 'Wholesale', value: customers.filter(c => c.customer_type === 'wholesale').length, color: colors.chart1 },
    { label: 'Retail', value: customers.filter(c => c.customer_type === 'retail').length, color: colors.chart2 },
  ];

  const orderColumns = [
    { key: 'order_number', title: 'Order #', width: 100, render: (v: string) => (
      <Text style={{ fontSize: 11, fontWeight: '600', color: colors.primary, fontFamily: 'monospace' }}>{v}</Text>
    )},
    { key: 'order_date', title: 'Date', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '-'}</Text>
    )},
    { key: 'total', title: 'Total', width: 90, render: (v: number) => (
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>R{parseFloat(String(v || 0)).toLocaleString()}</Text>
    )},
    { key: 'status', title: 'Status', width: 100, render: (v: string) => <StatusBadge status={v} /> },
    { key: 'payment_status', title: 'Payment', width: 90, render: (v: string) => <StatusBadge status={v} /> },
  ];

  const customerColumns = [
    { key: 'name', title: 'Name', width: 130, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{v}</Text>
    )},
    { key: 'company', title: 'Company', width: 130 },
    { key: 'email', title: 'Email', width: 170 },
    { key: 'phone', title: 'Phone', width: 120 },
    { key: 'customer_type', title: 'Type', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, textTransform: 'capitalize', color: colors.textSecondary }}>{v}</Text>
    )},
    { key: 'credit_limit', title: 'Credit Limit', width: 100, render: (v: number) => (
      <Text style={{ fontSize: 12, color: colors.text }}>R{parseFloat(String(v || 0)).toLocaleString()}</Text>
    )},
  ];

  const handleAddCustomer = async (data: Record<string, string>) => {
    const { error } = await supabase.from('customers').insert({
      org_id: state.currentOrg?.id,
      name: data.name,
      company: data.company,
      email: data.email,
      phone: data.phone,
      customer_type: data.customer_type || 'retail',
      credit_limit: parseFloat(data.credit_limit) || 0,
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowCustomerForm(false); loadData(); Alert.alert('Success', 'Customer added'); }
  };

  const handleAddOrder = async (data: Record<string, string>) => {
    const total = parseFloat(data.total) || 0;
    const { error } = await supabase.from('sales_orders').insert({
      farm_id: state.currentFarm?.id,
      order_number: `ORD-${Date.now().toString().slice(-6)}`,
      total,
      subtotal: total,
      status: 'pending',
      payment_status: 'unpaid',
      notes: data.notes,
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowOrderForm(false); loadData(); Alert.alert('Success', 'Order created'); }
  };

  return (
    <AppLayout title="Sales & CRM" subtitle="Customer & Order Management">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Total Revenue" value={`R${(totalRevenue / 1000).toFixed(1)}k`} icon="cash-outline" iconColor="#059669" iconBg="#ecfdf5" change="+18.2%" changeType="up" />
          <KPICard title="Customers" value={customers.length} icon="people-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Pending Orders" value={pendingOrders} icon="time-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
          <KPICard title="Paid Orders" value={paidOrders} icon="checkmark-circle-outline" iconColor="#10b981" iconBg="#ecfdf5" />
        </View>

        <View style={{ marginVertical: spacing.md }}>
          <MiniChart title="Customer Segments" data={customerTypeData} type="donut" />
        </View>

        <View style={styles.tabRow}>
          {(['orders', 'customers'] as const).map(t => (
            <TouchableOpacity key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'orders' ? 'Sales Orders' : 'Customers'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'orders' ? (
          <>
            <DataTable
              title={`Orders (${orders.length})`}
              columns={orderColumns}
              data={orders}
              actions={[{ label: 'New Order', icon: 'add-circle-outline', onPress: () => setShowOrderForm(true) }]}
              onRowPress={(row) => Alert.alert(`Order ${row.order_number}`, `Date: ${row.order_date}\nTotal: R${row.total}\nStatus: ${row.status}\nPayment: ${row.payment_status}`)}
            />
            <PaginationControls
              page={orderPage}
              hasMore={hasMoreOrders}
              onPrevious={() => setOrderPage(current => Math.max(0, current - 1))}
              onNext={() => setOrderPage(current => current + 1)}
            />
          </>
        ) : (
          <>
            <DataTable
              title={`Customers (${customers.length})`}
              columns={customerColumns}
              data={customers}
              actions={[{ label: 'Add Customer', icon: 'add-circle-outline', onPress: () => setShowCustomerForm(true) }]}
              onRowPress={(row) => Alert.alert(row.name, `Company: ${row.company || 'N/A'}\nEmail: ${row.email}\nPhone: ${row.phone}\nType: ${row.customer_type}\nCredit: R${row.credit_limit}`)}
            />
            <PaginationControls
              page={customerPage}
              hasMore={hasMoreCustomers}
              onPrevious={() => setCustomerPage(current => Math.max(0, current - 1))}
              onNext={() => setCustomerPage(current => current + 1)}
            />
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <FormModal
        visible={showCustomerForm}
        title="Add Customer"
        fields={[
          { key: 'name', label: 'Full Name', required: true, placeholder: 'e.g., John Smith' },
          { key: 'company', label: 'Company', placeholder: 'e.g., Smith Farms' },
          { key: 'email', label: 'Email', placeholder: 'e.g., john@smith.com' },
          { key: 'phone', label: 'Phone', placeholder: '+1-555-0000' },
          { key: 'customer_type', label: 'Type', type: 'select', options: [
            { label: 'Retail', value: 'retail' }, { label: 'Wholesale', value: 'wholesale' },
          ]},
          { key: 'credit_limit', label: 'Credit Limit (R)', type: 'number', placeholder: '5000' },
        ]}
        onClose={() => setShowCustomerForm(false)}
        onSubmit={handleAddCustomer}
      />

      <FormModal
        visible={showOrderForm}
        title="Create Sales Order"
        fields={[
          { key: 'total', label: 'Total Amount (R)', type: 'number', required: true, placeholder: '0.00' },
          { key: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Order details...' },
        ]}
        onClose={() => setShowOrderForm(false)}
        onSubmit={handleAddOrder}
        submitLabel="Create Order"
      />
    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  tabRow: { flexDirection: 'row', marginBottom: spacing.lg, gap: spacing.sm },
  tab: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: '500' },
  tabTextActive: { color: '#fff' },
});
