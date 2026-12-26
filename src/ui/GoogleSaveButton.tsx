import React, { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Cloud, LogOut } from 'lucide-react';
import { supabase, signInWithGoogle, signOutCloud, pullCloudSave, pushCloudSave, type CloudStatus } from '../lib/cloudSave';
import type { SaveStateV1 } from '../core/progression';

interface Props {
  save: SaveStateV1;
  onCloudLoaded: (next: SaveStateV1) => void;
}

export const GoogleSaveButton: React.FC<Props> = ({ save, onCloudLoaded }) => {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<CloudStatus>('idle');

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        syncInitial(data.user);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      const next = session?.user ?? null;
      setUser(next);
      if (next) syncInitial(next);
      else setStatus('idle');
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncInitial = async (u: User) => {
    setStatus('syncing');
    try {
      const remote = await pullCloudSave(u);
      if (remote && remote.completedSectors.length >= save.completedSectors.length) {
        onCloudLoaded(remote);
      } else {
        await pushCloudSave(u, save);
      }
      setStatus('synced');
    } catch {
      setStatus('error');
    }
  };

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => signInWithGoogle()}
        className="dc-ghost-btn rounded-full px-3.5 py-1.5 text-[11px] flex items-center gap-2"
        aria-label="Sign in with Google for Cloud Save"
      >
        <Cloud className="w-3.5 h-3.5 text-sonar" />
        <span>Cloud Save</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5 dc-ghost-btn rounded-full pl-3 pr-2 py-1 text-[11px]">
      <span className="w-2 h-2 rounded-full bg-sonar" title={status} />
      <span className="max-w-[96px] truncate">{user.email?.split('@')[0] || 'Pilot'}</span>
      <button
        type="button"
        onClick={() => signOutCloud()}
        className="p-1 opacity-70 hover:opacity-100"
        aria-label="Sign out of Cloud Save"
      >
        <LogOut className="w-3 h-3" />
      </button>
    </div>
  );
};
