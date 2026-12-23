import { router } from 'expo-router';
import { ArrowRight, Clock, ShieldCheck, WifiOff } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText, Button, Hero, IconCircle, Screen } from '../../ui/components';
import { Logo } from '../../ui/Logo';

export default function Welcome() {
  const { t } = useTranslation();
  const features = [
    { icon: Clock, text: t('onboarding.welcomeFeature1'), tone: 'gold' as const },
    { icon: WifiOff, text: t('onboarding.welcomeFeature2'), tone: 'green' as const },
    { icon: ShieldCheck, text: t('onboarding.welcomeFeature3'), tone: 'indigo' as const },
  ];

  const hero = (
    <Hero>
      <View className="items-center gap-4 pt-4">
        <Logo size={112} />
        <AppText variant="heroTitle" className="text-center text-4xl">
          {t('onboarding.welcomeTitle')}
        </AppText>
        <AppText variant="heroBody" className="text-center">
          {t('onboarding.welcomeBody')}
        </AppText>
      </View>
    </Hero>
  );

  return (
    <Screen hero={hero}>
      {features.map((f) => (
        <View key={f.text} className="flex-row items-center gap-4">
          <IconCircle icon={f.icon} tone={f.tone} />
          <AppText variant="body" className="flex-1">
            {f.text}
          </AppText>
        </View>
      ))}
      <View className="mt-4">
        <Button testID="start" large icon={ArrowRight} label={t('onboarding.start')} onPress={() => router.push('/onboarding/age')} />
      </View>
    </Screen>
  );
}
