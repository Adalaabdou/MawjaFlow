import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AuthProvider } from '@/features/auth/AuthProvider';
import { BusinessProvider } from '@/features/business/BusinessProvider';
import i18n from '@/i18n';
import { applyLayoutDirection, detectDeviceLanguage } from '@/i18n/languages';
import { loadStoredLanguage } from '@/i18n/storage';
import { reloadApp } from '@/lib/app-reload';

// The splash stays visible until the language and the layout direction are resolved,
// so the user never sees a flash of the wrong direction.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { t } = useTranslation();
  const colorScheme = useColorScheme();

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      // The language picked in the app wins over the device language. On the very first
      // start there is nothing stored yet, so the device language is the starting point.
      const stored = await loadStoredLanguage();
      const language = stored ?? detectDeviceLanguage();

      if (cancelled) {
        return;
      }

      if (i18n.language !== language) {
        await i18n.changeLanguage(language);
      }

      // The direction follows the app language only, never the system locale.
      if (applyLayoutDirection(language)) {
        const reloading = await reloadApp();

        if (reloading) {
          // The reload restarts the app, the splash stays visible until then.
          return;
        }

        // No reload available: the direction is applied on the next manual restart.
        console.warn('[MawjaFlow] Layout direction changed, restart the app to apply it.');
      }

      if (!cancelled) {
        void SplashScreen.hideAsync();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AuthProvider>
      <BusinessProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <StatusBar style="auto" />
          <Stack>
            <Stack.Screen name="index" options={{ title: t('app.name') }} />
            <Stack.Screen name="sign-in" options={{ title: t('auth.signIn') }} />
            <Stack.Screen name="sign-up" options={{ title: t('auth.signUp') }} />
            <Stack.Screen name="onboarding" options={{ title: t('onboarding.title') }} />
            <Stack.Screen name="home" options={{ title: t('home.title') }} />
            <Stack.Screen name="products" options={{ title: t('products.title') }} />
            <Stack.Screen name="product/new" options={{ title: t('products.newProduct') }} />
            <Stack.Screen name="product/[id]" options={{ title: t('products.title') }} />
            <Stack.Screen name="import" options={{ title: t('import.title') }} />
            <Stack.Screen name="nfc-check" options={{ title: t('nfc.title') }} />
            <Stack.Screen name="tag/index" options={{ title: t('tag.title') }} />
            <Stack.Screen name="tag/inspect" options={{ title: t('tag.inspectTitle') }} />
            <Stack.Screen name="stock/index" options={{ title: t('stock.title') }} />
            <Stack.Screen name="stock/stocktake" options={{ title: t('stocktake.title') }} />
            <Stack.Screen name="stock/reorder" options={{ title: t('reorder.title') }} />
            <Stack.Screen name="stock/expiry" options={{ title: t('expiry.title') }} />
            <Stack.Screen name="stock/thresholds" options={{ title: t('thresholds.title') }} />
            <Stack.Screen name="labels/index" options={{ title: t('labels.title') }} />
            <Stack.Screen name="exports/index" options={{ title: t('exports.title') }} />
            <Stack.Screen name="analytics/index" options={{ title: t('analytics.title') }} />
            <Stack.Screen name="analytics/margin" options={{ title: t('analytics.margin') }} />
            <Stack.Screen
              name="analytics/best-sellers"
              options={{ title: t('analytics.bestSellers') }}
            />
            <Stack.Screen
              name="analytics/dead-stock"
              options={{ title: t('analytics.deadStock') }}
            />
            <Stack.Screen
              name="analytics/seasonality"
              options={{ title: t('analytics.seasonality') }}
            />
            <Stack.Screen name="analytics/forecast" options={{ title: t('analytics.forecast') }} />
            <Stack.Screen name="ideas/index" options={{ title: t('ideas.title') }} />
          </Stack>
        </ThemeProvider>
      </BusinessProvider>
    </AuthProvider>
  );
}
