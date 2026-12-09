import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { appStore, hydrateAppStore, persistAppState, useAppStore } from '../lib/store';
import { colors, darkColors } from '../lib/theme';
import { registerForPushNotifications, addNotificationListener, addNotificationResponseListener } from '../lib/notifications';
import { canAccessRoute, homeRouteForRole, normalizeRole } from '../lib/permissions';

const queryClient = new QueryClient();

if (typeof globalThis.fetch === 'undefined') {
  // @ts-ignore
  globalThis.fetch = fetch;
}

export default function RootLayout() {
  const [isReady, setIsReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [storeState] = useAppStore();
  const router = useRouter();
  const segments = useSegments();
  const themeColors = storeState.darkMode ? darkColors : colors;

  const syncSessionUser = async (session: any) => {
    if (!session?.user) {
      appStore.setState({ currentUser: null });
      await persistAppState();
      return;
    }

    const meta = session.user.user_metadata || {};
    let resolvedRole = meta.role || 'field_worker';
    let resolvedName = meta.full_name || session.user.email?.split('@')[0] || 'User';

    const { data: profile } = await supabase
      .from('users')
      .select('full_name, farm_id, org_id, roles(name)')
      .eq('id', session.user.id)
      .single();

    resolvedName = profile?.full_name || resolvedName;
    const roleRelation: any = profile?.roles;
    resolvedRole = (Array.isArray(roleRelation) ? roleRelation[0]?.name : roleRelation?.name) || resolvedRole;

    const updates: any = {
      currentUser: {
        id: session.user.id,
        name: resolvedName,
        role: resolvedRole,
        email: session.user.email || '',
      },
    };

    if (profile?.farm_id) {
      updates.currentFarm = {
        id: profile.farm_id,
        name: appStore.getState().currentFarm?.name || 'My Farm',
        location: appStore.getState().currentFarm?.location || '',
      };
    }

    if (profile?.org_id) {
      updates.currentOrg = {
        id: profile.org_id,
        name: appStore.getState().currentOrg?.name || 'My Organisation',
        slug: appStore.getState().currentOrg?.slug || 'default',
      };
    }

    appStore.setState(updates);
    await persistAppState();
  };

  useEffect(() => {
    hydrateAppStore().then(() => {
      setIsReady(true);
    });

    // Check initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setIsAuthenticated(!!session);
      await syncSessionUser(session);
      if (session) void registerForPushNotifications();
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
      // Supabase holds its auth lock while this callback runs. Awaiting a
      // Supabase query here (as syncSessionUser does) deadlocks every later
      // request whenever a stored session is refreshed at startup. Run it after.
      setTimeout(() => {
        void syncSessionUser(session).then(() => {
          if (session) void registerForPushNotifications();
        });
      }, 0);
    });

    // Handle foreground notifications
    const removeFgListener = addNotificationListener((notification) => {
      appStore.setState({ notifications: appStore.getState().notifications + 1 });
    });

    // Handle notification taps
    const removeResponseListener = addNotificationResponseListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.route) router.push(data.route as any);
    });

    return () => {
      subscription.unsubscribe();
      removeFgListener();
      removeResponseListener();
    };
  }, []);

  // Route protection
  const role = storeState.currentUser?.role;
  useEffect(() => {
    if (!isReady) return;
    const onLoginPage = segments[0] === 'login';

    if (!isAuthenticated && !onLoginPage) {
      router.replace('/login' as any);
    } else if (isAuthenticated && onLoginPage) {
      router.replace(homeRouteForRole(role) as any);
    } else if (
      isAuthenticated &&
      normalizeRole(role) === 'extension_officer' &&
      !canAccessRoute(role, `/${segments[0] ?? ''}`)
    ) {
      // Extension officers only work in the expert case queue, not in farm records.
      router.replace('/expert-cases' as any);
    }
  }, [isReady, isAuthenticated, segments, role]);

  if (!isReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: themeColors.bg }}>
        <ActivityIndicator size="large" color={themeColors.primary} />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <StatusBar style={storeState.darkMode ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="login" />
        <Stack.Screen name="index" />
        <Stack.Screen name="livestock" />
        <Stack.Screen name="poultry" />
        <Stack.Screen name="crops" />
        <Stack.Screen name="feeding" />
        <Stack.Screen name="inventory" />
        <Stack.Screen name="sales" />
        <Stack.Screen name="finance" />
        <Stack.Screen name="purchase-orders" />
        <Stack.Screen name="ai-scanner" />
        <Stack.Screen name="alerts" />
        <Stack.Screen name="expert-cases" />
        <Stack.Screen name="workflows" />
        <Stack.Screen name="reports" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="settings" />
      </Stack>
    </ErrorBoundary>
    </QueryClientProvider>
  );
}
