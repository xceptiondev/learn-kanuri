import { router } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from 'react-native';

import { bandFromAgeInput } from '../../profiles/age';
import { useProfiles } from '../../profiles/ProfileContext';
import { onboardingDraft } from '../../profiles/session';
import { AppText, Button, Card, PageHero, Screen } from '../../ui/components';
import { usePalette } from '../../ui/theme';

/**
 * Neutral age screen (SPEC §3, Google Play Families): empty by default, no
 * hint about which ages unlock what, no nudging. Only the band is kept.
 */
export default function AgeScreen() {
  const { t } = useTranslation();
  const { addingLearner, setAddingLearner } = useProfiles();
  const p = usePalette();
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

  // Adding a learner: Back cancels and returns to the Learners screen underneath.
  const onBack = () => (addingLearner ? setAddingLearner(false) : router.back());

  return (
    <Screen
      hero={<PageHero title={t('onboarding.ageTitle')} subtitle={t('onboarding.step', { n: 1, total: 3 })} onBack={onBack} backLabel={t('common.back')} />}
    >
      <AppText variant="muted">{t('onboarding.ageBody')}</AppText>
      <Card>
        <TextInput
          testID="age-input"
          accessibilityLabel={t('onboarding.ageLabel')}
          placeholder={t('onboarding.ageLabel')}
          placeholderTextColor={p.placeholder}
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
          className="min-h-[64px] rounded-2xl border-2 border-sand-200 bg-sand-50 px-4 text-center font-bold text-3xl text-ink dark:border-indigo-700 dark:bg-indigo-900 dark:text-sand-50"
        />
        {error ? (
          <AppText accessibilityLiveRegion="polite" className="text-clay-600 dark:text-gold-400">
            {error}
          </AppText>
        ) : null}
      </Card>
      <Button testID="age-continue" icon={ArrowRight} label={t('common.continue')} onPress={submit} />
    </Screen>
  );
}
