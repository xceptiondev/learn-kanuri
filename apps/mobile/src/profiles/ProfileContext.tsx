import { useSQLiteContext } from 'expo-sqlite';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as repo from './repo';
import type { LearnerProfile } from './types';

interface ProfileState {
  ready: boolean;
  profiles: LearnerProfile[];
  active: LearnerProfile | null;
  create: (input: Parameters<typeof repo.createProfile>[1]) => Promise<LearnerProfile>;
  activate: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const ProfileCtx = createContext<ProfileState | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [profiles, setProfiles] = useState<LearnerProfile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const apply = useCallback((list: LearnerProfile[], id: string | null) => {
    setProfiles(list);
    setActiveId(id && list.some((p) => p.id === id) ? id : (list[0]?.id ?? null));
    setReady(true);
  }, []);

  const refresh = useCallback(async () => {
    const [list, id] = await Promise.all([repo.listProfiles(db), repo.getActiveProfileId(db)]);
    apply(list, id);
  }, [db, apply]);

  useEffect(() => {
    let alive = true;
    Promise.all([repo.listProfiles(db), repo.getActiveProfileId(db)]).then(([list, id]) => {
      if (alive) apply(list, id);
    });
    return () => {
      alive = false;
    };
  }, [db, apply]);

  const create = useCallback<ProfileState['create']>(
    async (input) => {
      const p = await repo.createProfile(db, input);
      await repo.setActiveProfileId(db, p.id);
      await refresh();
      return p;
    },
    [db, refresh],
  );

  const activate = useCallback(
    async (id: string) => {
      await repo.setActiveProfileId(db, id);
      await refresh();
    },
    [db, refresh],
  );

  const remove = useCallback(
    async (id: string) => {
      await repo.deleteProfile(db, id);
      await refresh();
    },
    [db, refresh],
  );

  const value = useMemo<ProfileState>(
    () => ({ ready, profiles, active: profiles.find((p) => p.id === activeId) ?? null, create, activate, remove }),
    [ready, profiles, activeId, create, activate, remove],
  );

  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}

export function useProfiles(): ProfileState {
  const ctx = useContext(ProfileCtx);
  if (!ctx) throw new Error('useProfiles must be used inside ProfileProvider');
  return ctx;
}
