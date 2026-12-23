import { Redirect, router } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';

import { goHome } from '../../profiles/guards';
import { useProfiles } from '../../profiles/ProfileContext';
import { lockGate, onboardingDraft } from '../../profiles/session';
import { AVATARS, modeForBand } from '../../profiles/types';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Button, Card, PageHero, Screen } from '../../ui/components';
import { usePalette } from '../../ui/theme';

export default function NameScreen() {
  const { t } = useTranslation();
  const { create } = useProfiles();
  const p = usePalette();
  const [draft] = useState(onboardingDraft.get);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [busy, setBusy] = useState(false);

  // Reached without the age screen (e.g. a deep link): start again.
  if (!draft.band) return <Redirect href="/onboarding/age" />;
  const total = draft.band === 'adult' ? 3 : 2;

  const next = async () => {
    const name = nickname.trim() || t('onboarding.defaultNickname');
    if (draft.band === 'adult') {
      onboardingDraft.set({ nickname: name, avatar });
      router.push('/onboarding/mode');
      return;
    }
    setBusy(true);
    const profile = await create({ nickname: name, avatar, ageBand: draft.band!, mode: modeForBand(draft.band!) });
    onboardingDraft.clear();
    lockGate();
    goHome(profile);
  };

  return (
    <Screen
      hero={
        <PageHero
          title={t('onboarding.nameTitle')}
          subtitle={t('onboarding.step', { n: 2, total })}
          onBack={() => router.back()}
          backLabel={t('common.back')}
        />
      }
    >
      <AppText variant="muted">{t('onboarding.nameBody')}</AppText>
      <Card>
        <TextInput
          testID="nickname-input"
          accessibilityLabel={t('onboarding.nameLabel')}
          placeholder={t('onboarding.nameLabel')}
          placeholderTextColor={p.placeholder}
          value={nickname}
          onChangeText={(v) => setNickname(v.slice(0, 30))}
          maxLength={30}
          autoComplete="off"
          autoCorrect={false}
          importantForAutofill="no"
          className="min-h-[56px] rounded-2xl border-2 border-sand-200 bg-sand-50 px-4 font-semibold text-xl text-ink dark:border-indigo-700 dark:bg-indigo-900 dark:text-sand-50"
        />
      </Card>
      <AppText variant="heading">{t('onboarding.avatarLabel')}</AppText>
      <View className="flex-row flex-wrap justify-between gap-y-3" accessibilityRole="radiogroup">
        {AVATARS.map((a) => {
          const selected = avatar === a;
          return (
            <Pressable
              key={a}
              accessibilityRole="radio"
              accessibilityLabel={a}
              accessibilityState={{ selected }}
              onPress={() => setAvatar(a)}
              className={`h-[76px] w-[23%] items-center justify-center rounded-3xl border-2 ${
                selected ? 'border-gold-500 bg-indigo-600' : 'border-sand-200 bg-white dark:border-indigo-700 dark:bg-indigo-800'
              }`}
            >
              <Text className="text-4xl">{avatarGlyph(a)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button testID="name-continue" icon={ArrowRight} label={t('common.continue')} onPress={() => void next()} disabled={busy} />
    </Screen>
  );
}
