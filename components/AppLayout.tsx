import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal, Pressable, useWindowDimensions } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { useAppStore, farmOptions } from '../lib/store';
import { supabase } from '../lib/supabase';
import { canAccessRoute } from '../lib/permissions';
import { useOpenAlertCount } from '../lib/alerts';
import OfflineBanner from './OfflineBanner';

const SIDEBAR_WIDTH = 280;

interface NavItem {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  /** Which AgriVoice check to open; both are on the same page. */
  mode?: 'maize' | 'livestock';
}

const navSections: { title: string; items: NavItem[] }[] = [
  {
    title: 'AGRIVOICE',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: 'grid-outline', route: '/' },
      { key: 'maize-check', label: 'Maize Check', icon: 'scan-outline', route: '/ai-scanner', mode: 'maize' },
      { key: 'livestock-check', label: 'Livestock Check', icon: 'medkit-outline', route: '/ai-scanner', mode: 'livestock' },
      { key: 'expert-cases', label: 'Expert Cases', icon: 'clipboard-outline', route: '/expert-cases' },
      { key: 'alerts', label: 'Alerts', icon: 'notifications-outline', route: '/alerts' },
    ],
  },
  {
    title: 'FARM RECORDS',
    items: [
      { key: 'crops', label: 'Crops', icon: 'leaf-outline', route: '/crops' },
      { key: 'livestock', label: 'Livestock', icon: 'paw-outline', route: '/livestock' },
      { key: 'poultry', label: 'Poultry', icon: 'egg-outline', route: '/poultry' },
      { key: 'feeding', label: 'Smart Feeding', icon: 'nutrition-outline', route: '/feeding' },
      { key: 'workflows', label: 'Workflows', icon: 'git-branch-outline', route: '/workflows' },
    ],
  },
  {
    title: 'BUSINESS',
    items: [
      { key: 'inventory', label: 'Inventory', icon: 'cube-outline', route: '/inventory' },
      { key: 'purchase-orders', label: 'Purchase Orders', icon: 'cart-outline', route: '/purchase-orders' },
      { key: 'sales', label: 'Sales & CRM', icon: 'trending-up-outline', route: '/sales' },
      { key: 'finance', label: 'Finance', icon: 'wallet-outline', route: '/finance' },
      { key: 'reports', label: 'Reports', icon: 'bar-chart-outline', route: '/reports' },
    ],
  },
  {
    title: 'ACCOUNT',
    items: [
      { key: 'profile', label: 'My Profile', icon: 'person-outline', route: '/profile' },
      { key: 'settings', label: 'Settings', icon: 'settings-outline', route: '/settings' },
    ],
  },
];

const countLabel = (count: number) => (count > 99 ? '99+' : String(count));

interface AppLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export default function AppLayout({ children, title, subtitle }: AppLayoutProps) {
  const [state, setState] = useAppStore();
  // Kept here, not in the shared store: there, opening the menu redrew every page still loaded behind this one.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [farmPickerOpen, setFarmPickerOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const insets = useSafeAreaInsets();
  // On a phone the farm's name would leave no room for the page title, so only its icon is shown.
  const narrow = useWindowDimensions().width < 480;
  const role = state.currentUser?.role;
  // Extension officers work in the case queue only: no farm records, so no farm picker or farm alerts either.
  const seesFarm = canAccessRoute(role, '/alerts');
  const openAlerts = useOpenAlertCount(seesFarm ? state.currentFarm?.id : undefined);
  const initials = state.currentUser?.name?.split(' ').map(n => n[0]).join('') || '?';

  const toggleSidebar = () => setSidebarOpen(open => !open);

  const navigateTo = (item: Pick<NavItem, 'route' | 'mode'>) => {
    setSidebarOpen(false);
    const params = item.mode ? { mode: item.mode } : undefined;
    // Already on this page: switch the check instead of opening the page a second time.
    if (item.route === pathname) {
      if (params) router.setParams(params);
      return;
    }
    router.push({ pathname: item.route, params } as any);
  };

  const selectFarm = (farm: typeof farmOptions[0]) => {
    setState({ currentFarm: farm });
    setFarmPickerOpen(false);
  };

  const isActive = (item: NavItem) => {
    if (item.route === '/') return pathname === '/';
    if (!pathname.startsWith(item.route)) return false;
    return !item.mode || item.mode === (mode === 'livestock' ? 'livestock' : 'maize');
  };

  return (
    <View style={styles.container}>
      <OfflineBanner />
      {/* Top Navbar */}
      <View style={[styles.topNav, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topNavLeft}>
          <TouchableOpacity onPress={toggleSidebar} style={styles.menuBtn} accessibilityLabel="Open menu">
            <Ionicons name="menu-outline" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.titleWrap}>
            <Text style={styles.pageTitle} numberOfLines={1}>{title}</Text>
            {subtitle && <Text style={styles.pageSubtitle} numberOfLines={1}>{subtitle}</Text>}
          </View>
        </View>
        <View style={styles.topNavRight}>
          {seesFarm && (
            <>
              <TouchableOpacity
                style={styles.farmSwitcher}
                onPress={() => setFarmPickerOpen(true)}
                accessibilityLabel={`Farm: ${state.currentFarm?.name || 'none selected'}`}
              >
                <Ionicons name="business-outline" size={16} color={colors.primary} />
                {!narrow && (
                  <>
                    <Text style={styles.farmName} numberOfLines={1}>{state.currentFarm?.name || 'Select Farm'}</Text>
                    <Ionicons name="chevron-down" size={14} color={colors.textTertiary} />
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.navIcon}
                onPress={() => navigateTo({ route: '/alerts' })}
                accessibilityLabel={`Alerts, ${openAlerts} open`}
              >
                <Ionicons name="notifications-outline" size={20} color={colors.textSecondary} />
                {openAlerts > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifText}>{countLabel(openAlerts)}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity style={styles.avatar} onPress={() => navigateTo({ route: '/profile' })} accessibilityLabel="My profile">
            <Text style={styles.avatarText}>{initials}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Content, kept above the phone's own navigation bar */}
      <View style={[styles.content, { paddingBottom: insets.bottom }]}>
        {children}
      </View>

      {/* Sidebar Overlay */}
      {sidebarOpen && (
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
              <TouchableOpacity onPress={toggleSidebar} accessibilityLabel="Close menu">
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
                <Text style={styles.orgRole}>{role}</Text>
              </View>
            </View>

            {/* Nav Items */}
            <ScrollView style={styles.navList} showsVerticalScrollIndicator={false}>
              {navSections.map((section, index) => {
                const items = section.items.filter(item => canAccessRoute(role, item.route));
                if (items.length === 0) return null;
                return (
                  <View key={section.title}>
                    <Text style={[styles.navSection, index === 0 && styles.navSectionFirst]}>{section.title}</Text>
                    {items.map(item => {
                      const active = isActive(item);
                      return (
                        <TouchableOpacity
                          key={item.key}
                          style={[styles.navItem, active && styles.navItemActive]}
                          onPress={() => navigateTo(item)}
                        >
                          <Ionicons
                            name={active ? item.icon.replace('-outline', '') as any : item.icon}
                            size={20}
                            color={active ? colors.sidebarTextActive : colors.sidebarText}
                          />
                          <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
                          {item.key === 'alerts' && openAlerts > 0 && (
                            <View style={styles.navBadge}>
                              <Text style={styles.navBadgeText}>{countLabel(openAlerts)}</Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              })}
              <View style={{ height: spacing.lg }} />
            </ScrollView>

            {/* Sidebar Footer */}
            <View style={[styles.sidebarFooter, { paddingBottom: insets.bottom + spacing.lg }]}>
              <View style={styles.userRow}>
                <View style={styles.userAvatar}>
                  <Text style={styles.userAvatarText}>{initials}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{state.currentUser?.name}</Text>
                  <Text style={styles.userEmail}>{state.currentUser?.email}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.signOut}
                onPress={() => {
                  Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign Out', style: 'destructive', onPress: async () => {
                      setSidebarOpen(false);
                      await supabase.auth.signOut();
                    }},
                  ]);
                }}
              >
                <Ionicons name="log-out-outline" size={18} color={colors.error} />
                <Text style={styles.signOutText}>Sign Out</Text>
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
  titleWrap: { flex: 1 },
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
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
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
  navSectionFirst: { marginTop: spacing.xs },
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
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderRadius: borderRadius.md,
  },
  signOutText: { fontSize: 13, fontWeight: '600', color: colors.error },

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
