import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Screen } from '../../ui/components';

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title">{t('onboarding.welcomeTitle')}</AppText>
      <AppText variant="muted">{t('onboarding.welcomeBody')}</AppText>
      <Button testID="start" label={t('onboarding.start')} onPress={() => router.push('/onboarding/age')} />
    </Screen>
  );
}
