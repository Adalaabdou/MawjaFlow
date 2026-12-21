import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { colors } from '@/lib/theme';

/**
 * Entry screen: it only decides where the user has to go.
 *
 *   no session   -> /sign-in
 *   no business  -> /onboarding
 *   otherwise    -> /home
 */
export default function IndexScreen() {
  const { session, loading: authLoading } = useAuth();
  const { currentBusiness, loading: businessLoading } = useBusiness();

  // The session and the businesses must be known before choosing the screen,
  // otherwise the user would see a flash of the sign in screen.
  if (authLoading || businessLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/sign-in" />;
  }

  if (!currentBusiness) {
    return <Redirect href="/onboarding" />;
  }

  return <Redirect href="/home" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
