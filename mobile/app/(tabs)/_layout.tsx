import { Text, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router/tabs';
import { C } from '@/components/ui';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 20 }} accessible={false}>{glyph}</Text>;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: C.brand, tabBarInactiveTintColor: C.muted, headerStyle: { backgroundColor: C.navy }, headerTintColor: C.white, headerTitleStyle: { fontWeight: '700' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon('⌂') }} />
      <Tabs.Screen name="packages" options={{ title: 'Packages', tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="calculator" options={{ title: 'Calculator', tabBarIcon: icon('＋') }} />
      <Tabs.Screen name="bookings" options={{ title: 'My Bookings', tabBarIcon: icon('☰') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('◉') }} />
    </Tabs>
  );
}
