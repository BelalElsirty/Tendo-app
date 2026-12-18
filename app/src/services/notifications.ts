import { Platform } from 'react-native';

/**
 * Reminders arrive in Phase 3. Until then Tendo doesn't ask for permission at all: on iOS the system
 * prompt is effectively one-shot, so a "Don't Allow" given now, for notifications that never come,
 * would block reminders for good. Flip this when reminders are scheduled; users who never saw the
 * explainer (settings.notificationsAsked is false) then get it.
 */
export const REMINDERS_AVAILABLE = false;

/**
 * Asks the OS for notification permission. Only ever called after the in-app explainer's
 * Continue (PRD §25). Scheduling reminders arrives in Phase 3.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const N = await import('expo-notifications');
    const res = await N.requestPermissionsAsync();
    return res.granted;
  } catch {
    return false;
  }
}
