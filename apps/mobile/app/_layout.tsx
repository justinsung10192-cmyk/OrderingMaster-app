import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { queryClient, queryPersister } from '@/api/queryClient';
import { useAuthStore } from '@/store/authStore';
import type { Role } from '@/types';

function roleHome(role: Role): string {
  switch (role) {
    case 'admin':
      return '/(platform-admin)/schools';
    case 'class_admin':
      return '/(class-admin)/dashboard';
    default:
      return '/(user)/index';
  }
}

function RootNavigator(): React.ReactElement | null {
  const hydrated = useAuthStore((s) => s.hydrated);
  const user = useAuthStore((s) => s.user);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    useAuthStore.getState().hydrate();
  }, []);

  // 三層角色自動分流守衛
  useEffect(() => {
    if (!hydrated) return;
    const inAuth = segments[0] === '(auth)';

    if (!user && !inAuth) {
      router.replace('/(auth)/login');
    } else if (user && user.mustChangePassword && !inAuth) {
      router.replace('/(auth)/setup');
    } else if (user && !user.mustChangePassword && inAuth) {
      router.replace(roleHome(user.role));
    }
  }, [hydrated, user, segments, router]);

  if (!hydrated) {
    return null;
  }

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}

export default function RootLayout(): React.ReactElement {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister: queryPersister }}>
          <RootNavigator />
        </PersistQueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
