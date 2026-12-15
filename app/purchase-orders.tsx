import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Modal, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import AppLayout from '../components/AppLayout';
import DataTable from '../components/DataTable';
import KPICard from '../components/KPICard';
import StatusBadge from '../components/StatusBadge';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

interface LineItem {
  id: string;
  item_name: string;
  quantity: number;
  unit_cost: number;
}

export default function PurchaseOrdersPage() {
  const [state] = useAppStore();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showPreview, setShowPreview] = useState<any>(null);

  // Form State
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setSelectedSupplier('');
    setLineItems([]);
    setNotes('');
  };

  const { data: { orders = [], suppliers = [] } = {}, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['purchase_data', state.currentFarm?.id],
    queryFn: async () => {
      const [ordRes, supRes] = await Promise.all([
        supabase.from('purchase_orders').select('*').eq('farm_id', state.currentFarm?.id).order('created_at', { ascending: false }),
        supabase.from('suppliers').select('*').order('name'),
      ]);

      return {
        orders: ordRes.data || [],
        suppliers: supRes.data || [],
      };
    },
    enabled: !!state.currentFarm?.id,
  });

  const countOrders = (status: string) => orders.filter((o: any) => o.status === status).length;

  const addLineItem = () => {
    setLineItems([...lineItems, { id: Date.now().toString(), item_name: '', quantity: 1, unit_cost: 0 }]);
  };

  const updateLineItem = (id: string, field: keyof LineItem, value: any) => {
    setLineItems(lineItems.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const removeLineItem = (id: string) => {
    setLineItems(lineItems.filter(item => item.id !== id));
  };

  const calculateTotal = (items = lineItems) => items.reduce((sum, i) => sum + (i.quantity * i.unit_cost), 0);

  const submitOrderMutation = useMutation({
    mutationFn: async (isDraft: boolean) => {
      if (!selectedSupplier) throw new Error('Please select a supplier');
      if (
        lineItems.length === 0 ||
        lineItems.some(i => !i.item_name.trim() || i.quantity <= 0 || i.unit_cost < 0)
      ) {
        throw new Error('Please add valid line items');
      }

      const totalAmount = calculateTotal();
      const isApprovalRequired = totalAmount > 1000 && !isDraft;
      const newStatus = isDraft ? 'draft' : (isApprovalRequired ? 'submitted' : 'approved');

      const newOrder = {
        farm_id: state.currentFarm?.id,
        supplier_id: selectedSupplier,
        total_amount: totalAmount,
        status: newStatus,
        line_items: lineItems,
        notes,
      };

      const { data, error } = await supabase.from('purchase_orders').insert([newOrder]).select().single();
      if (error) throw error;

      if (isApprovalRequired && data) {
        const { error: wfError } = await supabase.from('workflows').insert([{
          farm_id: state.currentFarm?.id,
          workflow_type: 'purchase_order',
          title: `PO Approval - R${totalAmount}`,
          description: `Purchase order needs approval. ID: ${data.id}`,
          status: 'pending',
          priority: 'high',
        }]);
        if (wfError) throw wfError;
        return { message: 'Order over R1000 has been submitted for manager approval.' };
      }
      
      return { message: 'Purchase order created successfully.' };
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['purchase_data', state.currentFarm?.id] });
      setShowForm(false);
      resetForm();
      Alert.alert('Success', res.message);
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ orderId, newStatus }: { orderId: string; newStatus: string }) => {
      const { error } = await supabase.from('purchase_orders').update({ status: newStatus }).eq('id', orderId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase_data', state.currentFarm?.id] });
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const markAsReceivedMutation = useMutation({
    mutationFn: async (order: any) => {
      const { error } = await supabase.from('purchase_orders').update({ status: 'received' }).eq('id', order.id);
      if (error) throw error;

      const items = Array.isArray(order.line_items) ? order.line_items : [];
      for (const item of items) {
        const { data: existing } = await supabase.from('inventory').select('*').eq('item_name', item.item_name).single();
        if (existing) {
          await supabase.from('inventory').update({ quantity: existing.quantity + item.quantity }).eq('id', existing.id);
        } else {
          await supabase.from('inventory').insert([{
            farm_id: state.currentFarm?.id,
            item_name: item.item_name,
            category: 'supplies',
            quantity: item.quantity,
            unit: 'pcs',
            unit_cost: item.unit_cost,
            status: 'in_stock'
          }]);
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase_data', state.currentFarm?.id] });
      Alert.alert('Received', 'Order marked as received. Inventory has been automatically updated.');
    },
    onError: (err: any) => Alert.alert('Error', 'Failed to mark as received: ' + err.message),
  });

  const exportPDF = async () => {
    if (!showPreview) return;
    const supplierName = suppliers.find(s => s.id === showPreview.supplier_id)?.name || 'Unknown Supplier';
    
    const html = `
      <html>
        <body style="font-family: Arial, sans-serif; padding: 40px; color: #1e293b;">
          <div style="border-bottom: 2px solid #0f172a; padding-bottom: 20px; margin-bottom: 40px; display: flex; justify-content: space-between;">
            <div>
              <h1 style="margin: 0; font-size: 28px; font-weight: 800; letter-spacing: 1px;">PURCHASE ORDER</h1>
              <p style="margin: 5px 0 0 0; font-size: 14px; color: #64748b;">PO #: ${showPreview.id}</p>
              <p style="margin: 5px 0 0 0; font-size: 14px; color: #64748b;">Date: ${new Date(showPreview.created_at || Date.now()).toLocaleDateString()}</p>
            </div>
            <div style="text-align: right;">
              <span style="background: #e2e8f0; padding: 6px 12px; border-radius: 4px; font-weight: 600; text-transform: uppercase; font-size: 12px;">
                ${showPreview.status}
              </span>
            </div>
          </div>
          
          <div style="display: flex; justify-content: space-between; margin-bottom: 40px;">
            <div>
              <h3 style="margin: 0 0 10px 0; font-size: 16px;">From:</h3>
              <p style="margin: 0; font-size: 14px;">${state.currentOrg?.name || 'AgriFarm Enterprise'}</p>
              <p style="margin: 0; font-size: 14px;">${state.currentFarm?.name}</p>
              <p style="margin: 0; font-size: 14px;">${state.currentFarm?.location}</p>
            </div>
            <div>
              <h3 style="margin: 0 0 10px 0; font-size: 16px;">To:</h3>
              <p style="margin: 0; font-size: 14px;">${supplierName}</p>
            </div>
          </div>
          
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 40px;">
            <thead>
              <tr style="background: #f8fafc; border-bottom: 1px solid #cbd5e1; text-align: left;">
                <th style="padding: 12px; font-size: 12px;">Item Description</th>
                <th style="padding: 12px; font-size: 12px;">Qty</th>
                <th style="padding: 12px; font-size: 12px;">Unit Cost</th>
                <th style="padding: 12px; font-size: 12px; text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${(Array.isArray(showPreview.line_items) ? showPreview.line_items : []).map((i: any) => 
                '<tr style="border-bottom: 1px solid #e2e8f0;">' +
                  '<td style="padding: 12px; font-size: 14px;">' + i.item_name + '</td>' +
                  '<td style="padding: 12px; font-size: 14px;">' + i.quantity + '</td>' +
                  '<td style="padding: 12px; font-size: 14px;">R' + i.unit_cost.toFixed(2) + '</td>' +
                  '<td style="padding: 12px; font-size: 14px; text-align: right;">R' + (i.quantity * i.unit_cost).toFixed(2) + '</td>' +
                '</tr>'
              ).join('')}
            </tbody>
          </table>
          
          <div style="border-top: 2px solid #0f172a; padding-top: 20px; text-align: right;">
            <h2 style="margin: 0; font-size: 24px;">Total Amount: R${showPreview.total_amount?.toFixed(2)}</h2>
          </div>
        </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch (error) {
      Alert.alert('Error', 'Failed to generate PDF');
    }
  };

  const columns = [
    { key: 'id', title: 'PO #', width: 100, render: (v: string) => <Text style={styles.cellText}>{v?.slice(0, 8)}</Text> },
    { key: 'supplier_id', title: 'Supplier', width: 120, render: (v: string) => {
      const sup = suppliers.find(s => s.id === v);
      return <Text style={styles.cellText}>{sup ? sup.name : 'Unknown'}</Text>;
    }},
    { key: 'total_amount', title: 'Total', width: 90, render: (v: number) => <Text style={[styles.cellText, { fontWeight: '600' }]}>R{v?.toFixed(2)}</Text> },
    { key: 'status', title: 'Status', width: 100, render: (v: string) => <StatusBadge status={v} /> },
    { key: 'created_at', title: 'Date', width: 110, render: (v: string) => <Text style={styles.cellText}>{new Date(v).toLocaleDateString()}</Text> },
    { key: 'actions', title: 'Actions', width: 160, render: (_: any, row: any) => (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => setShowPreview(row)}>
          <Ionicons name="document-text-outline" size={14} color="#fff" />
          <Text style={styles.actionText}>View</Text>
        </TouchableOpacity>
        {row.status === 'approved' && (
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.info }]} onPress={() => updateStatusMutation.mutate({ orderId: row.id, newStatus: 'ordered' })}>
            <Text style={styles.actionText}>Order</Text>
          </TouchableOpacity>
        )}
        {row.status === 'ordered' && (
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.success }]} onPress={() => markAsReceivedMutation.mutate(row)}>
            <Text style={styles.actionText}>Receive</Text>
          </TouchableOpacity>
        )}
      </View>
    )}
  ];

  return (
    <AppLayout title="Purchase Orders" subtitle="Manage Suppliers & Inventory Purchases">
      <ScrollView 
        style={{ flex: 1 }} 
        contentContainerStyle={{ padding: spacing.lg }} 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        
        <View style={styles.kpiRow}>
          <KPICard title="Purchase Orders" value={orders.length} icon="cart-outline" iconColor="#3b82f6" iconBg="#eff6ff" />
          <KPICard title="Waiting for Approval" value={countOrders('submitted')} icon="time-outline" iconColor="#f59e0b" iconBg="#fffbeb" />
        </View>
        <View style={[styles.kpiRow, { marginBottom: spacing.lg }]}>
          <KPICard title="Approved" value={countOrders('approved')} icon="checkmark-circle-outline" iconColor="#10b981" iconBg="#ecfdf5" />
          <KPICard title="Received" value={countOrders('received')} icon="cube-outline" iconColor="#8b5cf6" iconBg="#f5f3ff" />
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <DataTable
            title={`Orders (${orders.length})`}
            columns={columns}
            data={orders}
            actions={[{ label: 'Create Order', icon: 'add-circle-outline', onPress: () => { resetForm(); setShowForm(true); } }]}
          />
        )}
        
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* CREATE PO MODAL */}
      <Modal visible={showForm} animationType="slide" transparent>
        <Pressable style={styles.modalOverlay} onPress={() => { setShowForm(false); resetForm(); }}>
          <Pressable style={styles.modalContent} onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Purchase Order</Text>
              <TouchableOpacity onPress={() => { setShowForm(false); resetForm(); }}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Supplier</Text>
              <View style={styles.selectBox}>
                {suppliers.map(s => (
                  <TouchableOpacity key={s.id} style={[styles.supplierChip, selectedSupplier === s.id && styles.supplierChipActive]} onPress={() => setSelectedSupplier(s.id)}>
                    <Text style={[styles.supplierChipText, selectedSupplier === s.id && styles.supplierChipTextActive]}>{s.name}</Text>
                  </TouchableOpacity>
                ))}
                {suppliers.length === 0 && <Text style={{ color: colors.textTertiary, fontSize: fontSize.sm }}>No suppliers available</Text>}
              </View>

              <View style={styles.lineItemsHeader}>
                <Text style={styles.inputLabel}>Line Items</Text>
                <TouchableOpacity onPress={addLineItem}>
                  <Text style={{ color: colors.primary, fontWeight: '600', fontSize: fontSize.sm }}>+ Add Item</Text>
                </TouchableOpacity>
              </View>

              {lineItems.map((item) => (
                <View key={item.id} style={styles.lineItemRow}>
                  <View style={{ flex: 2 }}>
                    <TextInput style={styles.input} placeholder="Item Name" value={item.item_name} onChangeText={v => updateLineItem(item.id, 'item_name', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextInput style={styles.input} placeholder="Qty" keyboardType="numeric" value={item.quantity.toString()} onChangeText={v => updateLineItem(item.id, 'quantity', parseFloat(v) || 0)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextInput style={styles.input} placeholder="Cost" keyboardType="numeric" value={item.unit_cost.toString()} onChangeText={v => updateLineItem(item.id, 'unit_cost', parseFloat(v) || 0)} />
                  </View>
                  <TouchableOpacity onPress={() => removeLineItem(item.id)} style={styles.removeBtn}>
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput style={[styles.input, { height: 80 }]} multiline placeholder="Additional notes..." value={notes} onChangeText={setNotes} />

              <View style={styles.totalBox}>
                <Text style={styles.totalLabel}>Total Estimated Cost:</Text>
                <Text style={styles.totalValue}>R{calculateTotal().toFixed(2)}</Text>
                {calculateTotal() > 1000 && <Text style={styles.approvalWarning}>Requires Manager Approval</Text>}
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => { setShowForm(false); resetForm(); }}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.draftBtn} onPress={() => submitOrderMutation.mutate(true)} disabled={submitOrderMutation.isPending}>
                <Text style={styles.draftBtnText}>Save Draft</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.submitBtn} onPress={() => submitOrderMutation.mutate(false)} disabled={submitOrderMutation.isPending}>
                {submitOrderMutation.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.submitBtnText}>Submit Order</Text>}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* PDF PREVIEW MODAL */}
      <Modal visible={!!showPreview} animationType="fade" transparent>
        <Pressable style={styles.modalOverlay} onPress={() => setShowPreview(null)}>
          <Pressable style={[styles.modalContent, styles.pdfModal]} onPress={e => e.stopPropagation()}>
            <ScrollView style={styles.pdfContainer}>
              <View style={styles.pdfHeader}>
                <View>
                  <Text style={styles.pdfTitle}>PURCHASE ORDER</Text>
                  <Text style={styles.pdfMeta}>PO #: {showPreview?.id}</Text>
                  <Text style={styles.pdfMeta}>Date: {new Date(showPreview?.created_at || Date.now()).toLocaleDateString()}</Text>
                </View>
                <View>
                  <StatusBadge status={showPreview?.status || 'draft'} />
                </View>
              </View>

              <View style={styles.pdfAddresses}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pdfSectionTitle}>From:</Text>
                  <Text style={styles.pdfText}>{state.currentOrg?.name || 'AgriFarm Enterprise'}</Text>
                  <Text style={styles.pdfText}>{state.currentFarm?.name}</Text>
                  <Text style={styles.pdfText}>{state.currentFarm?.location}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pdfSectionTitle}>To:</Text>
                  <Text style={styles.pdfText}>{suppliers.find(s => s.id === showPreview?.supplier_id)?.name || 'Unknown Supplier'}</Text>
                </View>
              </View>

              <View style={styles.pdfTable}>
                <View style={styles.pdfTableRowHeader}>
                  <Text style={[styles.pdfCol, { flex: 3 }]}>Item Description</Text>
                  <Text style={[styles.pdfCol, { flex: 1 }]}>Qty</Text>
                  <Text style={[styles.pdfCol, { flex: 1 }]}>Unit Cost</Text>
                  <Text style={[styles.pdfCol, { flex: 1, textAlign: 'right' }]}>Total</Text>
                </View>
                {(Array.isArray(showPreview?.line_items) ? showPreview.line_items : []).map((item: any, i: number) => (
                  <View key={i} style={styles.pdfTableRow}>
                    <Text style={[styles.pdfCell, { flex: 3 }]}>{item.item_name}</Text>
                    <Text style={[styles.pdfCell, { flex: 1 }]}>{item.quantity}</Text>
                    <Text style={[styles.pdfCell, { flex: 1 }]}>R{item.unit_cost?.toFixed(2)}</Text>
                    <Text style={[styles.pdfCell, { flex: 1, textAlign: 'right' }]}>R{(item.quantity * item.unit_cost).toFixed(2)}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.pdfTotals}>
                <Text style={styles.pdfTotalText}>Total Amount: R{showPreview?.total_amount?.toFixed(2)}</Text>
              </View>

              {showPreview?.notes ? (
                <View style={styles.pdfNotes}>
                  <Text style={styles.pdfSectionTitle}>Notes:</Text>
                  <Text style={styles.pdfText}>{showPreview.notes}</Text>
                </View>
              ) : null}
            </ScrollView>
            <View style={styles.pdfActions}>
              <TouchableOpacity style={styles.closePdfBtn} onPress={() => setShowPreview(null)}>
                <Text style={styles.closePdfText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.printBtn} onPress={exportPDF}>
                <Ionicons name="print-outline" size={18} color="#fff" />
                <Text style={styles.printBtnText}>Export PDF</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

    </AppLayout>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  cellText: { fontSize: fontSize.sm, color: colors.textSecondary },
  actionBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: borderRadius.sm, gap: 4 },
  actionText: { color: '#fff', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: colors.surface, borderTopLeftRadius: borderRadius.xl, borderTopRightRadius: borderRadius.xl, maxHeight: '90%', padding: spacing.xl },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  modalTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  modalBody: { flexGrow: 1, marginBottom: spacing.lg },
  inputLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.sm, marginTop: spacing.md },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: fontSize.md, color: colors.text, backgroundColor: colors.bg },
  selectBox: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  supplierChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  supplierChipActive: { backgroundColor: colors.primaryBg, borderColor: colors.primary },
  supplierChipText: { color: colors.textSecondary, fontWeight: '500' },
  supplierChipTextActive: { color: colors.primary, fontWeight: '700' },
  lineItemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.sm },
  lineItemRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm, alignItems: 'center' },
  removeBtn: { padding: spacing.sm },
  totalBox: { marginTop: spacing.xl, padding: spacing.lg, backgroundColor: colors.bg, borderRadius: borderRadius.md, alignItems: 'flex-end' },
  totalLabel: { fontSize: fontSize.sm, color: colors.textSecondary },
  totalValue: { fontSize: 24, fontWeight: '800', color: colors.text, marginVertical: spacing.xs },
  approvalWarning: { fontSize: fontSize.xs, color: colors.warning, fontWeight: '600' },
  modalFooter: { flexDirection: 'row', gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: spacing.lg },
  cancelBtn: { flex: 1, paddingVertical: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  cancelBtnText: { color: colors.textSecondary, fontWeight: '600' },
  draftBtn: { flex: 1, paddingVertical: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.bg, alignItems: 'center' },
  draftBtnText: { color: colors.textSecondary, fontWeight: '600' },
  submitBtn: { flex: 1.5, paddingVertical: spacing.md, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center' },
  submitBtnText: { color: '#fff', fontWeight: '600' },

  pdfModal: { height: '80%', padding: 0, overflow: 'hidden' },
  pdfContainer: { padding: 30, backgroundColor: '#fff', flex: 1 },
  pdfHeader: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: colors.text, paddingBottom: spacing.lg, marginBottom: spacing.xl },
  pdfTitle: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  pdfMeta: { fontSize: fontSize.xs, color: colors.textSecondary, marginTop: 4 },
  pdfAddresses: { flexDirection: 'row', gap: spacing.xl, marginBottom: spacing.xl },
  pdfSectionTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  pdfText: { fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: 2 },
  pdfTable: { borderWidth: 1, borderColor: colors.borderLight, borderRadius: borderRadius.sm, marginBottom: spacing.xl },
  pdfTableRowHeader: { flexDirection: 'row', backgroundColor: colors.bg, padding: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  pdfCol: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textSecondary },
  pdfTableRow: { flexDirection: 'row', padding: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  pdfCell: { fontSize: fontSize.sm, color: colors.text },
  pdfTotals: { alignItems: 'flex-end', borderTopWidth: 2, borderTopColor: colors.text, paddingTop: spacing.md, marginBottom: spacing.xl },
  pdfTotalText: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  pdfNotes: { backgroundColor: colors.bg, padding: spacing.md, borderRadius: borderRadius.sm },
  pdfActions: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.borderLight },
  closePdfBtn: { flex: 1, paddingVertical: spacing.md, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md },
  closePdfText: { color: colors.textSecondary, fontWeight: '600' },
  printBtn: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: spacing.md, backgroundColor: colors.text, borderRadius: borderRadius.md, alignItems: 'center' },
  printBtnText: { color: '#fff', fontWeight: '600' },
});
