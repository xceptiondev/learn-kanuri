import { Redirect, router } from 'expo-router';
import { MessageCircle, PenLine } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { goHome } from '../../profiles/guards';
import { useProfiles } from '../../profiles/ProfileContext';
import { lockGate, onboardingDraft } from '../../profiles/session';
import { modeForBand } from '../../profiles/types';
import { AppText, Card, IconCircle, PageHero, Screen } from '../../ui/components';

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
    goHome(profile);
  };

  const options = [
    { key: 'newcomer' as const, icon: MessageCircle, tone: 'green' as const, title: t('onboarding.modeNewcomer'), hint: t('onboarding.modeNewcomerHint') },
    { key: 'reader' as const, icon: PenLine, tone: 'gold' as const, title: t('onboarding.modeReader'), hint: t('onboarding.modeReaderHint') },
  ];

  return (
    <Screen
      hero={
        <PageHero
          title={t('onboarding.modeTitle')}
          subtitle={t('onboarding.step', { n: 3, total: 3 })}
          onBack={() => router.back()}
          backLabel={t('common.back')}
        />
      }
    >
      {options.map((o) => (
        <Card key={o.key} label={o.title} onPress={() => void choose(o.key)}>
          <View className="flex-row items-center gap-4">
            <IconCircle icon={o.icon} size={56} tone={o.tone} />
            <View className="flex-1 gap-1">
              <AppText variant="heading">{o.title}</AppText>
              <AppText variant="muted">{o.hint}</AppText>
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
