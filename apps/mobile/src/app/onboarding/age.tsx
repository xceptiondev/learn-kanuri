import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from 'react-native';

import { bandFromAgeInput } from '../../profiles/age';
import { onboardingDraft } from '../../profiles/session';
import { AppText, Button, Screen } from '../../ui/components';

/**
 * Neutral age screen (SPEC §3, Google Play Families): empty by default, no
 * hint about which ages unlock what, no nudging. Only the band is kept.
 */
export default function AgeScreen() {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const result = bandFromAgeInput(value);
    if (!result.ok) {
      const key = result.reason === 'empty' ? 'ageEmpty' : result.reason === 'not_a_number' ? 'ageInvalid' : 'ageRange';
      setError(t(`onboarding.${key}`));
      return;
    }
    onboardingDraft.clear();
    onboardingDraft.set({ band: result.band });
    setValue(''); // the exact age is discarded immediately
    router.push('/onboarding/name');
  };

  return (
    <Screen>
      <AppText variant="title">{t('onboarding.ageTitle')}</AppText>
      <AppText variant="muted">{t('onboarding.ageBody')}</AppText>
      <TextInput
        testID="age-input"
        accessibilityLabel={t('onboarding.ageLabel')}
        placeholder={t('onboarding.ageLabel')}
        value={value}
        onChangeText={(v) => {
          setValue(v.replace(/[^0-9]/g, '').slice(0, 3));
          setError(null);
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={3}
        autoComplete="off"
        importantForAutofill="no"
        returnKeyType="done"
        onSubmitEditing={submit}
        className="min-h-[56px] rounded-2xl border-2 border-sand-200 bg-white px-4 text-2xl text-ink"
      />
      {error ? (
        <AppText accessibilityLiveRegion="polite" className="text-clay-600">
          {error}
        </AppText>
      ) : null}
      <Button testID="age-continue" label={t('common.continue')} onPress={submit} />
    </Screen>
  );
}
