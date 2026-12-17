import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth';
import { C } from '@/components/ui';

export default function Root() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerStyle: { backgroundColor: C.navy }, headerTintColor: C.white, headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: C.mist } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ title: 'Log in', presentation: 'modal' }} />
          <Stack.Screen name="hotels" options={{ title: 'Hotels' }} />
          <Stack.Screen name="tickets" options={{ title: 'Group tickets' }} />
          <Stack.Screen name="package/[slug]" options={{ title: 'Umrah package' }} />
          <Stack.Screen name="hotel/[city]/[slug]" options={{ title: 'Hotel' }} />
          <Stack.Screen name="ticket/[id]" options={{ title: 'Group ticket' }} />
          <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
          <Stack.Screen name="hajj" options={{ title: 'Hajj 2028 registration' }} />
          <Stack.Screen name="b2b" options={{ title: 'B2B agent registration' }} />
          <Stack.Screen name="ledger" options={{ title: 'Agent ledger' }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
