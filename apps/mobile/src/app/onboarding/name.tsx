import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useProfiles } from '../../profiles/ProfileContext';
import { homeRouteFor } from '../../profiles/guards';
import { lockGate, onboardingDraft } from '../../profiles/session';
import { AVATARS, modeForBand } from '../../profiles/types';
import { AvatarGlyph } from '../../ui/avatar';
import { AppText, Button, Screen } from '../../ui/components';

export default function NameScreen() {
  const { t } = useTranslation();
  const { create } = useProfiles();
  const [draft] = useState(onboardingDraft.get);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [busy, setBusy] = useState(false);

  // Reached without the age screen (e.g. a deep link): start again.
  if (!draft.band) return <Redirect href="/onboarding/age" />;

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
    router.replace(homeRouteFor(profile));
  };

  return (
    <Screen>
      <AppText variant="title">{t('onboarding.nameTitle')}</AppText>
      <AppText variant="muted">{t('onboarding.nameBody')}</AppText>
      <TextInput
        testID="nickname-input"
        accessibilityLabel={t('onboarding.nameLabel')}
        placeholder={t('onboarding.nameLabel')}
        value={nickname}
        onChangeText={(v) => setNickname(v.slice(0, 30))}
        maxLength={30}
        autoComplete="off"
        autoCorrect={false}
        importantForAutofill="no"
        className="min-h-[56px] rounded-2xl border-2 border-sand-200 bg-white px-4 text-xl text-ink"
      />
      <AppText variant="heading">{t('onboarding.avatarLabel')}</AppText>
      <View className="flex-row flex-wrap gap-3" accessibilityRole="radiogroup">
        {AVATARS.map((a) => (
          <Pressable
            key={a}
            accessibilityRole="radio"
            accessibilityLabel={a}
            accessibilityState={{ selected: avatar === a }}
            onPress={() => setAvatar(a)}
            className={`h-16 w-16 items-center justify-center rounded-2xl ${avatar === a ? 'bg-indigo-600' : 'bg-sand-100'}`}
          >
            <Text className="text-3xl">
              <AvatarGlyph name={a} />
            </Text>
          </Pressable>
        ))}
      </View>
      <Button testID="name-continue" label={t('common.continue')} onPress={() => void next()} disabled={busy} />
    </Screen>
  );
}
