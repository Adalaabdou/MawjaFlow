/**
 * The suggestions of the language model.
 *
 * The suggestions are stored in the database: the owner dismisses the ones
 * they do not want, and a dismissed suggestion never comes back.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/** One suggestion of the model. */
export interface ProductIdeaRow {
  id: string;
  business_id: string;
  title: string;
  reason: string;
  category: string | null;
  dismissed_at: string | null;
  created_at: string;
}

/** The suggestions of the business that are not dismissed. */
export async function fetchProductIdeas(
  client: SupabaseClient,
  businessId: string,
): Promise<{ rows: ProductIdeaRow[]; error: string | null }> {
  const { data, error } = await client
    .from('product_ideas')
    .select('id, business_id, title, reason, category, dismissed_at, created_at')
    .eq('business_id', businessId)
    .is('dismissed_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    return { rows: [], error: error.message };
  }

  return { rows: (data ?? []) as ProductIdeaRow[], error: null };
}

/**
 * Dismisses a suggestion.
 *
 * Only an owner can do it: the database refuses the update for the other
 * members.
 */
export async function dismissProductIdea(
  client: SupabaseClient,
  ideaId: string,
): Promise<{ error: string | null; code: string | null }> {
  const { error } = await client
    .from('product_ideas')
    .update({ dismissed_at: new Date().toISOString() })
    .eq('id', ideaId);

  return { error: error?.message ?? null, code: error?.code ?? null };
}
