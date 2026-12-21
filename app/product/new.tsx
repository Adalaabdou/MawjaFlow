import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { createProduct } from '@/features/products/queries';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, spacing } from '@/lib/theme';

/** A product added by hand, without any import. */
export default function NewProductScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const businessId = currentBusiness?.id ?? null;

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [sku, setSku] = useState('');
  const [size, setSize] = useState('');
  const [colour, setColour] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSave = async () => {
    if (!client || !businessId) {
      return;
    }

    if (name.trim() === '') {
      setError(t('products.nameRequired'));
      return;
    }

    setBusy(true);
    setError(null);

    const parsedPrice = Number.parseFloat(price.replace(',', '.'));

    const result = await createProduct(
      client,
      businessId,
      {
        name: name.trim(),
        category: category.trim() === '' ? null : category.trim(),
        description: description.trim() === '' ? null : description.trim(),
      },
      [
        {
          sku: sku.trim() === '' ? null : sku.trim(),
          size: size.trim() === '' ? null : size.trim(),
          colour: colour.trim() === '' ? null : colour.trim(),
          price: Number.isFinite(parsedPrice) ? parsedPrice : null,
          cost: null,
          barcode: null,
        },
      ],
    );

    setBusy(false);

    if (!result.productId) {
      setError(result.code === '23505' ? t('products.skuDuplicate') : t('products.loadError'));
      return;
    }

    router.replace('/products');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('products.newProduct')}</Text>

        <TextField
          label={t('products.name')}
          value={name}
          onChangeText={setName}
          placeholder={t('products.name')}
        />

        <TextField
          label={t('products.category')}
          value={category}
          onChangeText={setCategory}
          placeholder={t('products.category')}
        />

        <TextField
          label={t('products.description')}
          value={description}
          onChangeText={setDescription}
          placeholder={t('products.description')}
          multiline
        />

        <TextField
          label={t('products.price')}
          value={price}
          onChangeText={setPrice}
          placeholder="0.00"
          keyboardType="decimal-pad"
        />

        <TextField
          label={t('products.sku')}
          value={sku}
          onChangeText={setSku}
          placeholder="SKU-1"
        />

        <View style={styles.row}>
          <View style={styles.half}>
            <TextField
              label={t('products.size')}
              value={size}
              onChangeText={setSize}
              placeholder="1L"
            />
          </View>
          <View style={styles.half}>
            <TextField
              label={t('products.colour')}
              value={colour}
              onChangeText={setColour}
              placeholder="Blue"
            />
          </View>
        </View>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        <PrimaryButton title={t('products.save')} onPress={() => void onSave()} loading={busy} />
        <PrimaryButton
          title={t('products.cancel')}
          onPress={() => router.back()}
          variant="secondary"
          disabled={busy}
        />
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
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
