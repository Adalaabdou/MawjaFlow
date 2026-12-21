/**
 * The push notifications.
 *
 * The phone registers its Expo push token in the database. The scheduled Edge
 * Function reads the tokens of a business and sends the alerts.
 *
 * The token never leaves the device except for the row it writes in the
 * database of the business.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

/** Why the token was not registered. */
export type PushSkipReason = 'not_a_device' | 'no_permission' | 'no_token' | 'failed';

export interface PushRegistration {
  /** True when the token is in the database. */
  registered: boolean;
  /** The reason when it is not. */
  reason: PushSkipReason | null;
}

/** The project id of Expo, when the app has one. */
function expoProjectId(): string | undefined {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const eas = extra.eas as { projectId?: string } | undefined;
  const projectId = extra.projectId as string | undefined;

  return eas?.projectId ?? projectId;
}

/**
 * Shows the notifications while the app is open.
 *
 * Without this, a notification that arrives while the app is in the foreground
 * is not shown at all.
 */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Registers the push token of this phone for the business.
 *
 * A simulator has no push token, so nothing is written there.
 */
export async function registerPushToken(
  client: SupabaseClient,
  businessId: string,
  userId: string,
): Promise<PushRegistration> {
  if (!Device.isDevice) {
    return { registered: false, reason: 'not_a_device' };
  }

  try {
    const permissions = await Notifications.getPermissionsAsync();
    let granted = permissions.granted;

    if (!granted && permissions.canAskAgain) {
      const asked = await Notifications.requestPermissionsAsync();

      granted = asked.granted;
    }

    if (!granted) {
      return { registered: false, reason: 'no_permission' };
    }

    const token = await Notifications.getExpoPushTokenAsync(
      expoProjectId() ? { projectId: expoProjectId() } : undefined,
    );

    if (!token.data) {
      return { registered: false, reason: 'no_token' };
    }

    const { error } = await client.from('push_tokens').upsert(
      {
        business_id: businessId,
        user_id: userId,
        token: token.data,
        platform: Platform.OS,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'token' },
    );

    if (error) {
      return { registered: false, reason: 'failed' };
    }

    return { registered: true, reason: null };
  } catch {
    return { registered: false, reason: 'failed' };
  }
}
