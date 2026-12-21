import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { callProductIdeas } from '@/features/ideas/api';
import { ideaErrorKey } from '@/features/ideas/errorKeys';
import {
  dismissProductIdea,
  fetchProductIdeas,
  type ProductIdeaRow,
} from '@/features/ideas/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/i18n/languages';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * The language of the app, without the region.
 *
 * The suggestions of the model are written in it, so the shopkeeper reads them
 * in the language of the app.
 */
function languageOf(language: string): SupportedLanguage {
  const code = language.split('-')[0];

  return (SUPPORTED_LANGUAGES as readonly string[]).includes(code)
    ? (code as SupportedLanguage)
    : 'en';
}

/**
 * The suggestions of the language model.
 *
 * The notice is not decoration: the model suggests, the owner decides.
 */
export default function IdeasScreen() {
  const { t, i18n } = useTranslation();
  const client = useSupabaseClient();
  const { currentBusiness, currentRole } = useBusiness();

  const [ideas, setIdeas] = useState<ProductIdeaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;
  const isOwner = currentRole === 'owner';

  const load = useCallback(async () => {
    if (!client || !businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const result = await fetchProductIdeas(client, businessId);

    setIdeas(result.rows);
    setError(friendlyError(result.error, t));
    setLoading(false);
  }, [businessId, client, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  const onAsk = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    const call = await callProductIdeas(client, businessId, languageOf(i18n.language));

    if (!call.ok) {
      setError(t(ideaErrorKey(call.error?.code ?? 'unknown')));
      setBusy(false);
      return;
    }

    setNotice(
      call.result && call.result.kept > 0
        ? t('ideas.newIdeas', { count: call.result.kept })
        : t('ideas.noNewIdeas'),
    );

    setBusy(false);
    await load();
  }, [businessId, client, i18n.language, load, t]);

  const onDismiss = useCallback(
    async (idea: ProductIdeaRow) => {
      if (!client) {
        return;
      }

      const result = await dismissProductIdea(client, idea.id);

      if (result.error) {
        setError(t('ideas.errors.dismiss'));
        return;
      }

      setIdeas((previous) => previous.filter((entry) => entry.id !== idea.id));
      setNotice(t('ideas.dismissed'));
    },
    [client, t],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('ideas.title')}</Text>

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>{t('ideas.noticeTitle')}</Text>
          <Text style={styles.noticeBody}>{t('ideas.noticeBody')}</Text>
        </View>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.success}>{notice}</Text> : null}
        {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

        <PrimaryButton
          title={busy ? t('ideas.asking') : t('ideas.ask')}
          onPress={() => void onAsk()}
          loading={busy}
        />

        {!loading && ideas.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardBody}>{t('ideas.empty')}</Text>
          </View>
        ) : null}

        {ideas.map((idea) => (
          <View key={idea.id} style={styles.card}>
            <Text style={styles.cardTitle}>{idea.title}</Text>

            {idea.category ? <Text style={styles.cardBody}>{idea.category}</Text> : null}

            <Text style={styles.reason}>{idea.reason}</Text>

            {isOwner ? (
              <PrimaryButton
                title={t('ideas.dismiss')}
                onPress={() => void onDismiss(idea)}
                variant="secondary"
              />
            ) : null}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  notice: {
    backgroundColor: '#FFF6E5',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  noticeTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  noticeBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  cardBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  reason: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: spacing.xs,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  success: {
    color: colors.success,
    fontSize: 13,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
