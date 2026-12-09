import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import AppLayout from '../components/AppLayout';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../lib/store';

export default function ProfilePage() {
  const [state, setState] = useAppStore();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'profile' | 'password' | 'activity'>('profile');
  
  // Profile Form State
  const [fullName, setFullName] = useState(state.currentUser?.name || '');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  // Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const { data: profileData, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const { data: userData } = await supabase.from('users').select('phone').eq('id', user.id).single();
      const { data: logs } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      return {
        user,
        phone: userData?.phone || user.user_metadata?.phone || '',
        logs: logs || [],
      };
    },
  });

  // Sync state once data loads
  React.useEffect(() => {
    if (profileData) {
      setFullName(profileData.user.user_metadata?.full_name || state.currentUser?.name || '');
      setPhone(profileData.phone);
      setAvatarUrl(profileData.user.user_metadata?.avatar_url || '');
    }
  }, [profileData, state.currentUser?.name]);

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      if (!fullName) throw new Error('Full Name is required');

      const { data: { user }, error: authError } = await supabase.auth.updateUser({
        data: { full_name: fullName, phone, avatar_url: avatarUrl }
      });
      if (authError) throw authError;

      if (user) {
        await supabase.from('users').update({ 
          full_name: fullName, 
          phone 
        }).eq('id', user.id);
      }
      return fullName;
    },
    onSuccess: (updatedName) => {
      setState({ currentUser: state.currentUser ? { ...state.currentUser, name: updatedName } : null });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      Alert.alert('Success', 'Profile updated successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (!currentPassword || !newPassword || !confirmPassword) {
        throw new Error('All password fields are required');
      }
      if (newPassword !== confirmPassword) {
        throw new Error('New passwords do not match');
      }

      const email = state.currentUser?.email || '';
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });

      if (signInError) throw new Error('Current password is incorrect');

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (updateError) throw updateError;
    },
    onSuccess: () => {
      Alert.alert('Success', 'Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const tabs = [
    { key: 'profile' as const, label: 'Profile Details', icon: 'person-outline' as const },
    { key: 'password' as const, label: 'Security', icon: 'lock-closed-outline' as const },
    { key: 'activity' as const, label: 'Activity', icon: 'pulse-outline' as const },
  ];

  const lastLogin = profileData?.user ? new Date(profileData.user.last_sign_in_at || Date.now()).toLocaleString() : 'Unknown';
  const auditLogs = profileData?.logs || [];

  return (
    <AppLayout title="My Profile" subtitle="Manage your account settings and security">
      <ScrollView 
        style={{ flex: 1 }} 
        contentContainerStyle={{ padding: spacing.lg }} 
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
      >
        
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

        {isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            {tab === 'profile' && (
              <View>
                <View style={styles.card}>
                  <View style={styles.avatarContainer}>
                    <View style={styles.avatarLarge}>
                      <Text style={styles.avatarLargeText}>
                        {fullName?.split(' ').map(n => n[0]).join('') || 'U'}
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.cardTitle}>{fullName}</Text>
                      <Text style={styles.infoValue}>{state.currentUser?.email}</Text>
                      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                        <View style={styles.badge}><Text style={styles.badgeText}>{state.currentUser?.role}</Text></View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Last Login</Text>
                    <Text style={styles.infoValue}>{lastLogin}</Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Assigned Farms</Text>
                    <Text style={styles.infoValue}>{state.currentFarm?.name || 'Main Farm'}</Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Edit Profile</Text>
                  
                  <Text style={styles.inputLabel}>Full Name</Text>
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Enter full name"
                  />

                  <Text style={styles.inputLabel}>Phone Number</Text>
                  <TextInput
                    style={styles.input}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="Enter phone number"
                    keyboardType="phone-pad"
                  />

                  <Text style={styles.inputLabel}>Avatar URL</Text>
                  <TextInput
                    style={styles.input}
                    value={avatarUrl}
                    onChangeText={setAvatarUrl}
                    placeholder="https://example.com/avatar.png"
                    autoCapitalize="none"
                  />

                  <TouchableOpacity style={styles.button} onPress={() => updateProfileMutation.mutate()} disabled={updateProfileMutation.isPending}>
                    {updateProfileMutation.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save Changes</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {tab === 'password' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Change Password</Text>
                
                <Text style={styles.inputLabel}>Current Password</Text>
                <TextInput
                  style={styles.input}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Enter current password"
                  secureTextEntry
                />

                <Text style={styles.inputLabel}>New Password</Text>
                <TextInput
                  style={styles.input}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Enter new password"
                  secureTextEntry
                />

                <Text style={styles.inputLabel}>Confirm New Password</Text>
                <TextInput
                  style={styles.input}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Confirm new password"
                  secureTextEntry
                />

                <TouchableOpacity style={styles.button} onPress={() => changePasswordMutation.mutate()} disabled={changePasswordMutation.isPending}>
                  {changePasswordMutation.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Update Password</Text>}
                </TouchableOpacity>
              </View>
            )}

            {tab === 'activity' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Recent Activity</Text>
                {auditLogs.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="document-text-outline" size={40} color={colors.textTertiary} />
                    <Text style={styles.emptyText}>No activity logs found</Text>
                    <Text style={styles.emptySubtext}>Your actions will be recorded here</Text>
                  </View>
                ) : (
                  auditLogs.map((log: any, i: number) => (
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
          </>
        )}
        <View style={{ height: 40 }} />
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
  cardTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  avatarContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderLight, paddingBottom: spacing.lg },
  avatarLarge: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarLargeText: { fontSize: fontSize.xl, color: '#fff', fontWeight: '700' },
  badge: { backgroundColor: colors.primaryBg, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: borderRadius.sm },
  badgeText: { fontSize: 10, fontWeight: '700', color: colors.primary, textTransform: 'uppercase' },
  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  infoLabel: { fontSize: fontSize.sm, color: colors.textSecondary },
  infoValue: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  inputLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.xs, marginTop: spacing.md },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: fontSize.md,
    color: colors.text, backgroundColor: colors.bg,
  },
  button: {
    backgroundColor: colors.primary, borderRadius: borderRadius.md,
    paddingVertical: spacing.md, alignItems: 'center', marginTop: spacing.xl,
  },
  buttonText: { color: '#fff', fontSize: fontSize.md, fontWeight: '600' },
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