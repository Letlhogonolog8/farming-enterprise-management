import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions, Modal, Pressable } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { useAppStore, farmOptions } from '../lib/store';
import { supabase } from '../lib/supabase';
import { canAccessRoute } from '../lib/permissions';
import OfflineBanner from './OfflineBanner';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SIDEBAR_WIDTH = 280;

interface NavItem {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  badge?: number;
}

const navItems: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'grid-outline', route: '/' },
  { key: 'livestock', label: 'Livestock', icon: 'paw-outline', route: '/livestock' },
  { key: 'poultry', label: 'Poultry', icon: 'egg-outline', route: '/poultry' },
  { key: 'crops', label: 'Crops', icon: 'leaf-outline', route: '/crops' },
  { key: 'feeding', label: 'Smart Feeding', icon: 'nutrition-outline', route: '/feeding' },
  { key: 'inventory', label: 'Inventory', icon: 'cube-outline', route: '/inventory' },
  { key: 'purchase-orders', label: 'Purchase Orders', icon: 'cart-outline', route: '/purchase-orders' },
  { key: 'sales', label: 'Sales & CRM', icon: 'trending-up-outline', route: '/sales' },
  { key: 'finance', label: 'Finance', icon: 'wallet-outline', route: '/finance' },
  { key: 'ai-scanner', label: 'AI Disease Scan', icon: 'scan-outline', route: '/ai-scanner' },
  { key: 'alerts', label: 'Alerts', icon: 'notifications-outline', route: '/alerts', badge: 6 },
  { key: 'expert-cases', label: 'Expert Cases', icon: 'clipboard-outline', route: '/expert-cases' },
  { key: 'workflows', label: 'Workflows', icon: 'git-branch-outline', route: '/workflows' },
  { key: 'reports', label: 'Reports', icon: 'bar-chart-outline', route: '/reports' },
  { key: 'profile', label: 'My Profile', icon: 'person-outline', route: '/profile' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline', route: '/settings' },
];

interface AppLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export default function AppLayout({ children, title, subtitle }: AppLayoutProps) {
  const [state, setState] = useAppStore();
  const [farmPickerOpen, setFarmPickerOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const mainNavItems = navItems.slice(0, 5).filter(item => canAccessRoute(state.currentUser?.role, item.route));
  const operationsNavItems = navItems.slice(5, 10).filter(item => canAccessRoute(state.currentUser?.role, item.route));
  const managementNavItems = navItems.slice(10).filter(item => canAccessRoute(state.currentUser?.role, item.route));

  const toggleSidebar = () => setState({ sidebarOpen: !state.sidebarOpen });

  const navigateTo = (route: string) => {
    setState({ sidebarOpen: false });
    router.push(route as any);
  };

  const selectFarm = (farm: typeof farmOptions[0]) => {
    setState({ currentFarm: farm });
    setFarmPickerOpen(false);
  };

  const isActive = (route: string) => {
    if (route === '/') return pathname === '/';
    return pathname.startsWith(route);
  };

  return (
    <View style={styles.container}>
      <OfflineBanner />
      {/* Top Navbar */}
      <View style={[styles.topNav, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topNavLeft}>
          <TouchableOpacity onPress={toggleSidebar} style={styles.menuBtn}>
            <Ionicons name="menu-outline" size={24} color={colors.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.pageTitle}>{title}</Text>
            {subtitle && <Text style={styles.pageSubtitle}>{subtitle}</Text>}
          </View>
        </View>
        <View style={styles.topNavRight}>
          <TouchableOpacity style={styles.farmSwitcher} onPress={() => setFarmPickerOpen(true)}>
            <Ionicons name="business-outline" size={16} color={colors.primary} />
            <Text style={styles.farmName} numberOfLines={1}>{state.currentFarm?.name || 'Select Farm'}</Text>
            <Ionicons name="chevron-down" size={14} color={colors.textTertiary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.navIcon} onPress={() => navigateTo('/alerts')}>
            <Ionicons name="notifications-outline" size={20} color={colors.textSecondary} />
            {state.notifications > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifText}>{state.notifications}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatar} onPress={() => navigateTo('/profile')}>
            <Text style={styles.avatarText}>
              {state.currentUser?.name?.split(' ').map(n => n[0]).join('') || 'JW'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Content */}
      <View style={styles.content}>
        {children}
      </View>

      {/* Sidebar Overlay */}
      {state.sidebarOpen && (
        <Pressable style={styles.overlay} onPress={toggleSidebar}>
          <Pressable style={styles.sidebar} onPress={e => e.stopPropagation()}>
            {/* Sidebar Header */}
            <View style={[styles.sidebarHeader, { paddingTop: insets.top + 16 }]}>
              <View style={styles.logoRow}>
                <View style={styles.logoIcon}>
                  <Ionicons name="leaf" size={20} color="#fff" />
                </View>
                <View>
                  <Text style={styles.logoText}>AgriFarm</Text>
                  <Text style={styles.logoSubtext}>Enterprise Suite</Text>
                </View>
              </View>
              <TouchableOpacity onPress={toggleSidebar}>
                <Ionicons name="close" size={22} color={colors.sidebarText} />
              </TouchableOpacity>
            </View>

            {/* Org Info */}
            <View style={styles.orgInfo}>
              <View style={styles.orgIcon}>
                <Ionicons name="business" size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.orgName}>{state.currentOrg?.name}</Text>
                <Text style={styles.orgRole}>{state.currentUser?.role}</Text>
              </View>
            </View>

            {/* Nav Items */}
            <ScrollView style={styles.navList} showsVerticalScrollIndicator={false}>
              {mainNavItems.length > 0 && <Text style={styles.navSection}>MAIN MENU</Text>}
              {mainNavItems.map(item => (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.navItem, isActive(item.route) && styles.navItemActive]}
                  onPress={() => navigateTo(item.route)}
                >
                  <Ionicons
                    name={isActive(item.route) ? item.icon.replace('-outline', '') as any : item.icon}
                    size={20}
                    color={isActive(item.route) ? colors.sidebarTextActive : colors.sidebarText}
                  />
                  <Text style={[styles.navLabel, isActive(item.route) && styles.navLabelActive]}>
                    {item.label}
                  </Text>
                  {item.badge && (
                    <View style={styles.navBadge}>
                      <Text style={styles.navBadgeText}>{item.badge}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}

              {operationsNavItems.length > 0 && <Text style={styles.navSection}>OPERATIONS</Text>}
              {operationsNavItems.map(item => (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.navItem, isActive(item.route) && styles.navItemActive]}
                  onPress={() => navigateTo(item.route)}
                >
                  <Ionicons
                    name={isActive(item.route) ? item.icon.replace('-outline', '') as any : item.icon}
                    size={20}
                    color={isActive(item.route) ? colors.sidebarTextActive : colors.sidebarText}
                  />
                  <Text style={[styles.navLabel, isActive(item.route) && styles.navLabelActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}

              {managementNavItems.length > 0 && <Text style={styles.navSection}>MANAGEMENT</Text>}
              {managementNavItems.map(item => (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.navItem, isActive(item.route) && styles.navItemActive]}
                  onPress={() => navigateTo(item.route)}
                >
                  <Ionicons
                    name={isActive(item.route) ? item.icon.replace('-outline', '') as any : item.icon}
                    size={20}
                    color={isActive(item.route) ? colors.sidebarTextActive : colors.sidebarText}
                  />
                  <Text style={[styles.navLabel, isActive(item.route) && styles.navLabelActive]}>
                    {item.label}
                  </Text>
                  {item.badge && (
                    <View style={styles.navBadge}>
                      <Text style={styles.navBadgeText}>{item.badge}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Sidebar Footer */}
            <View style={styles.sidebarFooter}>
              <View style={styles.userRow}>
                <View style={styles.userAvatar}>
                  <Text style={styles.userAvatarText}>
                    {state.currentUser?.name?.split(' ').map(n => n[0]).join('')}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{state.currentUser?.name}</Text>
                  <Text style={styles.userEmail}>{state.currentUser?.email}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: 'rgba(239,68,68,0.12)', borderRadius: 8 }}
                onPress={() => {
                  Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign Out', style: 'destructive', onPress: async () => {
                      setState({ sidebarOpen: false });
                      await supabase.auth.signOut();
                    }},
                  ]);
                }}
              >
                <Ionicons name="log-out-outline" size={18} color="#ef4444" />
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#ef4444' }}>Sign Out</Text>
              </TouchableOpacity>
            </View>

          </Pressable>
        </Pressable>
      )}

      {/* Farm Picker Modal */}
      <Modal visible={farmPickerOpen} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setFarmPickerOpen(false)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Farm</Text>
            {farmOptions.map(farm => (
              <TouchableOpacity
                key={farm.id}
                style={[styles.farmOption, state.currentFarm?.id === farm.id && styles.farmOptionActive]}
                onPress={() => selectFarm(farm)}
              >
                <View style={styles.farmOptionIcon}>
                  <Ionicons
                    name={state.currentFarm?.id === farm.id ? 'checkmark-circle' : 'business-outline'}
                    size={20}
                    color={state.currentFarm?.id === farm.id ? colors.primary : colors.textTertiary}
                  />
                </View>
                <View>
                  <Text style={[styles.farmOptionName, state.currentFarm?.id === farm.id && { color: colors.primary }]}>
                    {farm.name}
                  </Text>
                  <Text style={styles.farmOptionLoc}>{farm.location}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.sm,
  },
  topNavLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  menuBtn: { padding: spacing.xs },
  pageTitle: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  pageSubtitle: { fontSize: fontSize.xs, color: colors.textTertiary, marginTop: 1 },
  topNavRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  farmSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    maxWidth: 160,
  },
  farmName: { fontSize: fontSize.xs, color: colors.primary, fontWeight: '600', maxWidth: 90 },
  navIcon: { padding: spacing.xs, position: 'relative' },
  notifBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: colors.error,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifText: { fontSize: 9, color: '#fff', fontWeight: '700' },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: fontSize.xs, color: '#fff', fontWeight: '700' },
  content: { flex: 1 },

  // Sidebar
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    zIndex: 100,
  },
  sidebar: {
    width: SIDEBAR_WIDTH,
    height: '100%',
    backgroundColor: colors.sidebarBg,
  },
  sidebarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logoIcon: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: fontSize.lg, fontWeight: '800', color: '#fff' },
  logoSubtext: { fontSize: fontSize.xs, color: colors.sidebarText, marginTop: -2 },
  orgInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    margin: spacing.lg,
    padding: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: borderRadius.md,
  },
  orgIcon: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orgName: { fontSize: fontSize.sm, color: '#fff', fontWeight: '600' },
  orgRole: { fontSize: fontSize.xs, color: colors.sidebarText },
  navList: { flex: 1, paddingHorizontal: spacing.md },
  navSection: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.sidebarText,
    letterSpacing: 1,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
    marginLeft: spacing.md,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: 2,
  },
  navItemActive: {
    backgroundColor: 'rgba(5, 150, 105, 0.15)',
  },
  navLabel: { fontSize: fontSize.sm, color: colors.sidebarText, flex: 1, fontWeight: '500' },
  navLabelActive: { color: colors.sidebarTextActive, fontWeight: '600' },
  navBadge: {
    backgroundColor: colors.error,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: borderRadius.full,
    minWidth: 20,
    alignItems: 'center',
  },
  navBadgeText: { fontSize: 10, color: '#fff', fontWeight: '700' },
  sidebarFooter: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: { fontSize: fontSize.sm, color: '#fff', fontWeight: '700' },
  userName: { fontSize: fontSize.sm, color: '#fff', fontWeight: '600' },
  userEmail: { fontSize: fontSize.xs, color: colors.sidebarText },

  // Farm Picker Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xxl,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xxl,
    width: '100%',
    maxWidth: 400,
    ...shadows.lg,
  },
  modalTitle: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.lg,
  },
  farmOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: borderRadius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  farmOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryBg,
  },
  farmOptionIcon: { width: 32, alignItems: 'center' },
  farmOptionName: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  farmOptionLoc: { fontSize: fontSize.xs, color: colors.textTertiary },
});
