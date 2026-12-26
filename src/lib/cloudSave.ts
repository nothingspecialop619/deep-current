import { createClient, type User } from '@supabase/supabase-js';
import { parseSave, persistSave, type SaveStateV1 } from '../core/progression';

export const GAME_ID = 'deep_current';

const SUPABASE_URL = 'https://fxbqimtxpoldvaafslht.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Y3Uok6mO9tcUp1_zcwlHDA_OqLVP72z';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export type CloudStatus = 'idle' | 'syncing' | 'synced' | 'error';

export async function signInWithGoogle(): Promise<void> {
  await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
}

export async function signOutCloud(): Promise<void> {
  await supabase.auth.signOut();
}

export async function pullCloudSave(user: User): Promise<SaveStateV1 | null> {
  const { data, error } = await supabase
    .from('game_cloud_saves')
    .select('save_data')
    .eq('user_id', user.id)
    .eq('game_id', GAME_ID)
    .maybeSingle();
  if (error || !data?.save_data) return null;
  const payload = typeof data.save_data === 'string' ? data.save_data : JSON.stringify(data.save_data);
  return parseSave(payload);
}

/** Explicit versioned push — no global localStorage monkey-patching! */
export async function pushCloudSave(user: User, save: SaveStateV1): Promise<boolean> {
  const { error } = await supabase.from('game_cloud_saves').upsert(
    {
      user_id: user.id,
      game_id: GAME_ID,
      save_data: save,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,game_id' },
  );
  if (!error) persistSave(save);
  return !error;
}
