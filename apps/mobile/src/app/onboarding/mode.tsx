import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useProfiles } from '../../profiles/ProfileContext';
import { homeRouteFor } from '../../profiles/guards';
import { lockGate, onboardingDraft } from '../../profiles/session';
import { modeForBand } from '../../profiles/types';
import { AppText, Card, Screen } from '../../ui/components';

/** Adults only: choose between practical phrases and reading/writing. */
export default function ModeScreen() {
  const { t } = useTranslation();
  const { create } = useProfiles();
  const [draft] = useState(onboardingDraft.get);
  const [busy, setBusy] = useState(false);

  if (draft.band !== 'adult' || !draft.nickname || !draft.avatar) return <Redirect href="/onboarding/age" />;

  const choose = async (choice: 'newcomer' | 'reader') => {
    if (busy) return;
    setBusy(true);
    const profile = await create({
      nickname: draft.nickname!,
      avatar: draft.avatar!,
      ageBand: 'adult',
      mode: modeForBand('adult', choice),
    });
    onboardingDraft.clear();
    lockGate();
    router.replace(homeRouteFor(profile));
  };

  return (
    <Screen>
      <AppText variant="title">{t('onboarding.modeTitle')}</AppText>
      <Card label={t('onboarding.modeNewcomer')} onPress={() => void choose('newcomer')}>
        <AppText variant="heading">{t('onboarding.modeNewcomer')}</AppText>
        <AppText variant="muted">{t('onboarding.modeNewcomerHint')}</AppText>
      </Card>
      <Card label={t('onboarding.modeReader')} onPress={() => void choose('reader')}>
        <AppText variant="heading">{t('onboarding.modeReader')}</AppText>
        <AppText variant="muted">{t('onboarding.modeReaderHint')}</AppText>
      </Card>
    </Screen>
  );
}
