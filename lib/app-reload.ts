import { DevSettings } from 'react-native';
import * as Updates from 'expo-updates';

/**
 * Reloads the app so React Native can apply a new layout direction.
 *
 * React Native reads the direction flags once, when the root surface is created, so the app
 * has to be reloaded after `I18nManager.allowRTL` / `forceRTL` changed. On an EAS build
 * expo-updates handles it, in a local development build expo-updates is disabled and the
 * dev client reload is used instead.
 *
 * @returns true when the app is reloading, false when the user has to restart it by hand.
 */
export async function reloadApp(): Promise<boolean> {
  try {
    await Updates.reloadAsync();
    return true;
  } catch {
    // expo-updates is disabled in local development builds.
    if (__DEV__) {
      DevSettings.reload();
      return true;
    }
    return false;
  }
}
