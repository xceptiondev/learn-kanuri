import { type ReactNode, useMemo, useState } from 'react';

import { ProfileCtx, type ProfileState } from '../profiles/ProfileContext';
import type { LearnerProfile } from '../profiles/types';

/** In-memory ProfileProvider for tests: same contract, no database. */
export function FakeProfiles({ initial = [], children }: { initial?: LearnerProfile[]; children: ReactNode }) {
  const [profiles, setProfiles] = useState<LearnerProfile[]>(initial);
  const [activeId, setActiveId] = useState<string | null>(initial[0]?.id ?? null);
  const [addingLearner, setAddingLearner] = useState(false);

  const value = useMemo<ProfileState>(() => {
    const active = profiles.find((x) => x.id === activeId) ?? null;
    return {
      ready: true,
      profiles,
      active,
      addingLearner,
      setAddingLearner,
      needsOnboarding: profiles.length === 0 || addingLearner,
      create: async (input) => {
        const p: LearnerProfile = { id: `p${profiles.length + 1}`, createdAt: 0, ...input };
        setProfiles((l) => [...l, p]);
        setActiveId(p.id);
        setAddingLearner(false);
        return p;
      },
      activate: async (id) => setActiveId(id),
      remove: async (id) => setProfiles((l) => l.filter((x) => x.id !== id)),
    };
  }, [profiles, activeId, addingLearner]);

  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}
