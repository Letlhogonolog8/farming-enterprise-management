import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import AppLayout from '../components/AppLayout';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';
import { isAdminLike } from '../lib/permissions';
import { useThemeColors } from '../lib/useTheme';

export default function SettingsPage() {
  const [state, setState] = useAppStore();
  const themeColors = useThemeColors();
  const [tab, setTab] = useState<'general' | 'users' | 'roles' | 'audit'>('general');
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [notifications, setNotifications] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const canManageSettings = isAdminLike(state.currentUser?.role);
  const handleDarkModeToggle = (value: boolean) => setState({ darkMode: value });

  const loadData = async () => {
    try {
      const [uRes, rRes, aRes] = await Promise.all([
        supabase.from('users').select('*, roles(name)').order('full_name').limit(100),
        supabase.from('roles').select('*').order('name').limit(50),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(20),
      ]);
      if (uRes.error) throw uRes.error;
      if (rRes.error) throw rRes.error;
      if (aRes.error) throw aRes.error;
      setUsers(uRes.data || []);
      setRoles(rRes.data || []);
      setAuditLogs(aRes.data || []);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load settings data');
    }
  };

  useEffect(() => { loadData(); }, []);

  const tabs = [
    { key: 'general' as const, label: 'General', icon: 'settings-outline' as const },
    { key: 'users' as const, label: 'Users', icon: 'people-outline' as const },
    { key: 'roles' as const, label: 'Roles', icon: 'shield-outline' as const },
    { key: 'audit' as const, label: 'Audit Log', icon: 'document-text-outline' as const },
  ];

  const userColumns = [
    { key: 'full_name', title: 'Name', width: 130, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{v}</Text>
    )},
    { key: 'email', title: 'Email', width: 200 },
    { key: 'roles', title: 'Role', width: 110, render: (v: any) => (
      <StatusBadge status={v?.name === 'Admin' ? 'critical' : v?.name === 'Farm Manager' ? 'high' : 'info'} />
    )},
    { key: 'is_active', title: 'Status', width: 80, render: (v: boolean) => (
      <StatusBadge status={v ? 'active' : 'inactive'} />
    )},
  ];

  const roleColumns = [
    { key: 'name', title: 'Role', width: 130, render: (v: string) => (
      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{v}</Text>
    )},
    { key: 'description', title: 'Description', width: 200 },
    { key: 'is_system', title: 'Type', width: 80, render: (v: boolean) => (
      <Text style={{ fontSize: 11, color: v ? colors.primary : colors.textTertiary, fontWeight: '600' }}>{v ? 'System' : 'Custom'}</Text>
    )},
    { key: 'permissions', title: 'Permissions', width: 120, render: (v: any[]) => (
      <Text style={{ fontSize: 11, color: colors.textSecondary }}>{Array.isArray(v) ? v.length : 0} permissions</Text>
    )},
  ];

  // Permissions matrix
  const permissionsMatrix = [
    { module: 'Dashboard', admin: true, manager: true, vet: true, worker: true, accountant: true },
    { module: 'Livestock', admin: true, manager: true, vet: true, worker: false, accountant: false },
    { module: 'Poultry', admin: true, manager: true, vet: true, worker: false, accountant: false },
    { module: 'Crops', admin: true, manager: true, vet: false, worker: false, accountant: false },
    { module: 'Inventory', admin: true, manager: true, vet: false, worker: false, accountant: true },
    { module: 'Sales', admin: true, manager: false, vet: false, worker: false, accountant: true },
    { module: 'Finance', admin: true, manager: false, vet: false, worker: false, accountant: true },
    { module: 'AI Scanner', admin: true, manager: true, vet: true, worker: false, accountant: false },
    { module: 'Alerts', admin: true, manager: true, vet: true, worker: true, accountant: false },
    { module: 'Workflows', admin: true, manager: true, vet: false, worker: true, accountant: false },
    { module: 'Reports', admin: true, manager: true, vet: false, worker: false, accountant: true },
    { module: 'Settings', admin: true, manager: false, vet: false, worker: false, accountant: false },
  ];

  return (
    <AppLayout title="Settings" subtitle="System Configuration & Administration">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg }}
        showsVerticalScrollIndicator={false}
      >
        {!canManageSettings ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Restricted</Text>
            <Text style={styles.emptyText}>Only administrators and farm managers can access settings.</Text>
          </View>
        ) : (
          <>
        {/* Tab Switcher */}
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

        {tab === 'general' && (
          <View>
            {/* Organization Info */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Organization</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Name</Text>
                <Text style={styles.infoValue}>{state.currentOrg?.name}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Slug</Text>
                <Text style={[styles.infoValue, { fontFamily: 'monospace' }]}>{state.currentOrg?.slug}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Plan</Text>
                <StatusBadge status="active" />
              </View>
            </View>

            {/* Farm Info */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Current Farm</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Name</Text>
                <Text style={styles.infoValue}>{state.currentFarm?.name}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Location</Text>
                <Text style={styles.infoValue}>{state.currentFarm?.location}</Text>
              </View>
            </View>

            {/* Preferences */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Preferences</Text>
              <View style={styles.switchRow}>
                <View>
                  <Text style={styles.switchLabel}>Push Notifications</Text>
                  <Text style={styles.switchDesc}>Receive alerts and updates</Text>
                </View>
                <Switch value={notifications} onValueChange={setNotifications} trackColor={{ true: colors.primary }} />
              </View>
              <View style={styles.switchRow}>
                <View>
                  <Text style={styles.switchLabel}>Email Alerts</Text>
                  <Text style={styles.switchDesc}>Critical alerts via email</Text>
                </View>
                <Switch value={emailAlerts} onValueChange={setEmailAlerts} trackColor={{ true: colors.primary }} />
              </View>
              <View style={styles.switchRow}>
                <View>
                  <Text style={styles.switchLabel}>Dark Mode</Text>
                  <Text style={styles.switchDesc}>Switch to dark theme</Text>
                </View>
                <Switch value={state.darkMode} onValueChange={handleDarkModeToggle} trackColor={{ true: themeColors.primary }} />
              </View>
            </View>

            {/* Permissions Matrix */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Permissions Matrix</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={styles.matrixHeader}>
                    <View style={{ width: 100 }}><Text style={styles.matrixHeaderText}>Module</Text></View>
                    <View style={{ width: 60, alignItems: 'center' }}><Text style={styles.matrixHeaderText}>Admin</Text></View>
                    <View style={{ width: 60, alignItems: 'center' }}><Text style={styles.matrixHeaderText}>Mgr</Text></View>
                    <View style={{ width: 60, alignItems: 'center' }}><Text style={styles.matrixHeaderText}>Vet</Text></View>
                    <View style={{ width: 60, alignItems: 'center' }}><Text style={styles.matrixHeaderText}>Worker</Text></View>
                    <View style={{ width: 60, alignItems: 'center' }}><Text style={styles.matrixHeaderText}>Acct</Text></View>
                  </View>
                  {permissionsMatrix.map((row, i) => (
                    <View key={i} style={[styles.matrixRow, i % 2 === 0 && { backgroundColor: '#fafbfc' }]}>
                      <View style={{ width: 100 }}><Text style={styles.matrixModule}>{row.module}</Text></View>
                      {[row.admin, row.manager, row.vet, row.worker, row.accountant].map((v, j) => (
                        <View key={j} style={{ width: 60, alignItems: 'center' }}>
                          <Ionicons
                            name={v ? 'checkmark-circle' : 'close-circle'}
                            size={18}
                            color={v ? colors.success : colors.textTertiary}
                          />
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </View>
        )}

        {tab === 'users' && (
          <DataTable
            title={`Users (${users.length})`}
            columns={userColumns}
            data={users}
            onRowPress={(row) => Alert.alert(row.full_name, `Email: ${row.email}\nRole: ${row.roles?.name || 'N/A'}\nActive: ${row.is_active ? 'Yes' : 'No'}\nPhone: ${row.phone || 'N/A'}`)}
          />
        )}

        {tab === 'roles' && (
          <View>
            <DataTable
              title={`Roles (${roles.length})`}
              columns={roleColumns}
              data={roles}
              onRowPress={(row) => {
                const perms = Array.isArray(row.permissions) ? row.permissions.join(', ') : 'None';
                Alert.alert(row.name, `${row.description}\n\nPermissions:\n${perms}`);
              }}
            />
          </View>
        )}

        {tab === 'audit' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Audit Log</Text>
            {auditLogs.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="document-text-outline" size={40} color={colors.textTertiary} />
                <Text style={styles.emptyText}>No audit logs yet</Text>
                <Text style={styles.emptySubtext}>Actions will be recorded here</Text>
              </View>
            ) : (
              auditLogs.map((log, i) => (
                <View key={log.id || i} style={styles.auditItem}>
                  <View style={styles.auditIcon}>
                    <Ionicons name="time" size={14} color={colors.textTertiary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.auditAction}>{log.action} - {log.entity_type}</Text>
                    <Text style={styles.auditTime}>{new Date(log.created_at).toLocaleString()}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
          </>
        )}
      </ScrollView>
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
  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  infoLabel: { fontSize: fontSize.sm, color: colors.textSecondary },
  infoValue: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  switchRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  switchLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  switchDesc: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 1 },
  matrixHeader: {
    flexDirection: 'row', backgroundColor: colors.bg, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  matrixHeaderText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase' },
  matrixRow: { flexDirection: 'row', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  matrixModule: { fontSize: fontSize.xs, fontWeight: '500', color: colors.text },
  emptyState: { alignItems: 'center', padding: spacing.xxxl, gap: spacing.sm },
  emptyText: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  emptySubtext: { fontSize: fontSize.sm, color: colors.textTertiary },
  auditItem: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  auditIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  auditAction: { fontSize: fontSize.sm, fontWeight: '500', color: colors.text },
  auditTime: { fontSize: fontSize.xs, color: colors.textTertiary },
});
