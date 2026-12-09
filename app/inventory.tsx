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

export default function InventoryPage() {
  const [state] = useAppStore();
  const [items, setItems] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [tab, setTab] = useState<'inventory' | 'suppliers'>('inventory');
  const [itemPage, setItemPage] = useState(0);
  const [supplierPage, setSupplierPage] = useState(0);
  const [hasMoreItems, setHasMoreItems] = useState(false);
  const [hasMoreSuppliers, setHasMoreSuppliers] = useState(false);

  const loadData = async () => {
    try {
      const [invRes, supRes] = await Promise.all([
        supabase.from('inventory').select('*').eq('farm_id', state.currentFarm?.id).order('item_name').range(itemPage * PAGE_SIZE, itemPage * PAGE_SIZE + PAGE_SIZE - 1),
        supabase.from('suppliers').select('*').eq('org_id', state.currentOrg?.id).order('name').range(supplierPage * PAGE_SIZE, supplierPage * PAGE_SIZE + PAGE_SIZE - 1),
      ]);
      if (invRes.error) throw invRes.error;
      if (supRes.error) throw supRes.error;
      setItems(invRes.data || []);
      setSuppliers(supRes.data || []);
      setHasMoreItems((invRes.data || []).length === PAGE_SIZE);
      setHasMoreSuppliers((supRes.data || []).length === PAGE_SIZE);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load inventory data');
    }
  };

  useEffect(() => {
    loadData();

    const inventoryChannel = supabase
      .channel(`inventory-changes-${state.currentFarm?.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory', filter: `farm_id=eq.${state.currentFarm?.id}` }, () => loadData())
      .subscribe();

    const supplierChannel = supabase
      .channel(`suppliers-changes-${state.currentOrg?.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'suppliers', filter: `org_id=eq.${state.currentOrg?.id}` }, () => loadData())
      .subscribe();

    return () => {
      void supabase.removeChannel(inventoryChannel);
      void supabase.removeChannel(supplierChannel);
    };
  }, [itemPage, supplierPage, state.currentFarm?.id, state.currentOrg?.id]);
  const onRefresh = async () => { setRefreshing(true); await loadData(); setRefreshing(false); };

  const totalItems = items.length;
  const lowStock = items.filter(i => i.status === 'low_stock' || (i.reorder_level && i.quantity <= i.reorder_level)).length;
  const totalValue = items.reduce((s, i) => s + (i.quantity * (i.unit_cost || 0)), 0);

  const categoryData = Object.entries(
    items.reduce((acc: Record<string, number>, i) => {
      acc[i.category] = (acc[i.category] || 0) + 1;
      return acc;
    }, {})
  ).map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value: value as number }));

  const invColumns = [
    { key: 'item_name', title: 'Item', width: 140, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{v}</Text>
    )},
    { key: 'category', title: 'Category', width: 90, render: (v: string) => (
      <Text style={{ fontSize: 12, color: colors.textSecondary, textTransform: 'capitalize' }}>{v}</Text>
    )},
    { key: 'sku', title: 'SKU', width: 100, render: (v: string) => (
      <Text style={{ fontSize: 11, color: colors.textTertiary, fontFamily: 'monospace' }}>{v || '-'}</Text>
    )},
    { key: 'quantity', title: 'Qty', width: 70, render: (v: number, row: any) => (
      <Text style={{ fontSize: 12, fontWeight: '700', color: row.reorder_level && v <= row.reorder_level ? colors.error : colors.text }}>
        {v?.toLocaleString()}
      </Text>
    )},
    { key: 'unit', title: 'Unit', width: 60 },
    { key: 'unit_cost', title: 'Cost', width: 70, render: (v: number) => (
      <Text style={{ fontSize: 12, color: colors.text }}>R{v?.toFixed(2)}</Text>
    )},
    { key: 'status', title: 'Status', width: 100, render: (v: string, row: any) => {
      const s = row.reorder_level && row.quantity <= row.reorder_level ? 'low_stock' : v;
      return <StatusBadge status={s} />;
    }},
  ];

  const supColumns = [
    { key: 'name', title: 'Supplier', width: 140, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{v}</Text>
    )},
    { key: 'contact_person', title: 'Contact', width: 110 },
    { key: 'email', title: 'Email', width: 160 },
    { key: 'phone', title: 'Phone', width: 120 },
    { key: 'payment_terms', title: 'Terms', width: 80 },
    { key: 'rating', title: 'Rating', width: 60, render: (v: number) => (
      <Text style={{ fontSize: 12, fontWeight: '600', color: v >= 4 ? colors.success : colors.warning }}>{v}/5</Text>
    )},
  ];

  const handleAddItem = async (data: Record<string, string>) => {
    const { error } = await supabase.from('inventory').insert({
      farm_id: state.currentFarm?.id,
      item_name: data.item_name,
      category: data.category,
      sku: data.sku,
      quantity: parseFloat(data.quantity) || 0,
      unit: data.unit,
      unit_cost: parseFloat(data.unit_cost) || 0,
      reorder_level: parseFloat(data.reorder_level) || null,
      status: 'in_stock',
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowForm(false); loadData(); Alert.alert('Success', 'Item added'); }
  };

  const handleAddSupplier = async (data: Record<string, string>) => {
    const { error } = await supabase.from('suppliers').insert({
      org_id: state.currentOrg?.id,
      name: data.name,
      contact_person: data.contact_person,
      email: data.email,
      phone: data.phone,
      payment_terms: data.payment_terms,
    });
    if (error) Alert.alert('Error', error.message);
    else { setShowSupplierForm(false); loadData(); Alert.alert('Success', 'Supplier added'); }
  };

  return (
    <AppLayout title="Inventory" subtitle="Stock & Supply Chain">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.kpiRow}>
          <KPICard title="Total SKUs" value={totalItems} icon="cube-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
          <KPICard title="Low Stock" value={lowStock} icon="alert-circle-outline" iconColor="#ef4444" iconBg="#fef2f2" change="Needs reorder" changeType="down" />
        </View>
        <View style={styles.kpiRow}>
          <KPICard title="Stock Value" value={`R${(totalValue / 1000).toFixed(1)}k`} icon="cash-outline" iconColor="#059669" iconBg="#ecfdf5" />
          <KPICard title="Suppliers" value={suppliers.length} icon="people-outline" iconColor="#8b5cf6" iconBg="#f5f3ff" />
        </View>

        <View style={{ marginVertical: spacing.md }}>
          <MiniChart title="Items by Category" data={categoryData} type="horizontal" />
        </View>

        {/* Tab Switcher */}
        <View style={styles.tabRow}>
          {(['inventory', 'suppliers'] as const).map(t => (
            <TouchableOpacity key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'inventory' ? 'Inventory Items' : 'Suppliers'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'inventory' ? (
          <>
            <DataTable
              title={`Inventory (${items.length})`}
              columns={invColumns}
              data={items}
              actions={[{ label: 'Add Item', icon: 'add-circle-outline', onPress: () => setShowForm(true) }]}
              onRowPress={(row) => Alert.alert(row.item_name, `SKU: ${row.sku}\nQty: ${row.quantity} ${row.unit}\nCost: R${row.unit_cost}\nLocation: ${row.location}\nReorder at: ${row.reorder_level}`)}
            />
            <PaginationControls
              page={itemPage}
              hasMore={hasMoreItems}
              onPrevious={() => setItemPage(current => Math.max(0, current - 1))}
              onNext={() => setItemPage(current => current + 1)}
            />
          </>
        ) : (
          <>
            <DataTable
              title={`Suppliers (${suppliers.length})`}
              columns={supColumns}
              data={suppliers}
              actions={[{ label: 'Add Supplier', icon: 'add-circle-outline', onPress: () => setShowSupplierForm(true) }]}
              onRowPress={(row) => Alert.alert(row.name, `Contact: ${row.contact_person}\nEmail: ${row.email}\nPhone: ${row.phone}\nTerms: ${row.payment_terms}\nRating: ${row.rating}/5`)}
            />
            <PaginationControls
              page={supplierPage}
              hasMore={hasMoreSuppliers}
              onPrevious={() => setSupplierPage(current => Math.max(0, current - 1))}
              onNext={() => setSupplierPage(current => current + 1)}
            />
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <FormModal
        visible={showForm}
        title="Add Inventory Item"
        fields={[
          { key: 'item_name', label: 'Item Name', required: true, placeholder: 'e.g., Cattle Feed' },
          { key: 'category', label: 'Category', type: 'select', required: true, options: [
            { label: 'Feed', value: 'feed' }, { label: 'Fertilizer', value: 'fertilizer' },
            { label: 'Chemical', value: 'chemical' }, { label: 'Veterinary', value: 'veterinary' },
            { label: 'Seeds', value: 'seeds' }, { label: 'Fuel', value: 'fuel' },
            { label: 'Equipment', value: 'equipment' }, { label: 'Packaging', value: 'packaging' },
          ]},
          { key: 'sku', label: 'SKU', placeholder: 'e.g., FD-CTL-002' },
          { key: 'quantity', label: 'Quantity', type: 'number', required: true, placeholder: '0' },
          { key: 'unit', label: 'Unit', required: true, placeholder: 'e.g., kg, liters, bags' },
          { key: 'unit_cost', label: 'Unit Cost (R)', type: 'number', placeholder: '0.00' },
          { key: 'reorder_level', label: 'Reorder Level', type: 'number', placeholder: 'Min qty before reorder' },
        ]}
        onClose={() => setShowForm(false)}
        onSubmit={handleAddItem}
      />

      <FormModal
        visible={showSupplierForm}
        title="Add Supplier"
        fields={[
          { key: 'name', label: 'Company Name', required: true, placeholder: 'e.g., AgriSupply Co.' },
          { key: 'contact_person', label: 'Contact Person', placeholder: 'e.g., John Doe' },
          { key: 'email', label: 'Email', placeholder: 'e.g., john@company.com' },
          { key: 'phone', label: 'Phone', placeholder: 'e.g., +1-555-0100' },
          { key: 'payment_terms', label: 'Payment Terms', type: 'select', options: [
            { label: 'COD', value: 'COD' }, { label: 'Net 15', value: 'Net 15' },
            { label: 'Net 30', value: 'Net 30' }, { label: 'Net 45', value: 'Net 45' },
            { label: 'Net 60', value: 'Net 60' },
          ]},
        ]}
        onClose={() => setShowSupplierForm(false)}
        onSubmit={handleAddSupplier}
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
