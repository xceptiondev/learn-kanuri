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
  /** True while an existing household is adding another learner (keeps onboarding reachable). */
  addingLearner: boolean;
  setAddingLearner: (v: boolean) => void;
  /** Onboarding is open only on first run or while adding a learner. */
  needsOnboarding: boolean;
}

const ProfileCtx = createContext<ProfileState | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [ready, setReady] = useState(false);
  const [profiles, setProfiles] = useState<LearnerProfile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [addingLearner, setAddingLearner] = useState(false);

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
      setAddingLearner(false);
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
    () => ({
      ready,
      profiles,
      active: profiles.find((p) => p.id === activeId) ?? null,
      create,
      activate,
      remove,
      addingLearner,
      setAddingLearner,
      needsOnboarding: profiles.length === 0 || addingLearner,
    }),
    [ready, profiles, activeId, create, activate, remove, addingLearner],
  );

  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}

/** Exported for tests that supply a fake profile state. */
export { ProfileCtx };
export type { ProfileState };

export function useProfiles(): ProfileState {
  const ctx = useContext(ProfileCtx);
  if (!ctx) throw new Error('useProfiles must be used inside ProfileProvider');
  return ctx;
}
