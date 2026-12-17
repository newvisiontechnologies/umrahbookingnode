import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { api } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let current: string | undefined;

/** Ask for permission and send this phone's Expo push token to the API, so every booking event reaches the phone. */
export async function registerPush() {
  if (!Device.isDevice) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Bookings', importance: Notifications.AndroidImportance.HIGH, lightColor: '#1FA055' });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;
  const projectId = (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) || Constants.easConfig?.projectId;
  if (!projectId) return;
  current = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api('/me/push-token', { method: 'POST', body: { token: current, platform: Platform.OS } });
}

export async function unregisterPush() {
  if (current) await api('/me/push-token', { method: 'DELETE', body: { token: current } });
  current = undefined;
}
