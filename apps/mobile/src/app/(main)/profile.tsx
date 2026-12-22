import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { needsParentGate } from '../../profiles/guards';
import { useProfiles } from '../../profiles/ProfileContext';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Button, Card, Screen } from '../../ui/components';

export default function ProfileTab() {
  const { t } = useTranslation();
  const { active } = useProfiles();

  const open = (dest: '/profiles' | '/settings') => {
    if (needsParentGate(active, dest === '/profiles' ? 'switch_profile' : 'open_settings')) {
      router.push({ pathname: '/parent-gate', params: { next: dest } });
    } else {
      router.push(dest);
    }
  };

  return (
    <Screen>
      <Card>
        <View className="flex-row items-center gap-3">
          <Text className="text-4xl" accessibilityElementsHidden importantForAccessibility="no">
            {avatarGlyph(active?.avatar ?? '')}
          </Text>
          <View>
            <AppText variant="heading">{active?.nickname}</AppText>
            <AppText variant="muted">{active ? t(`groups.${active.mode}`) : ''}</AppText>
          </View>
        </View>
      </Card>
      <Button testID="open-profiles" tone="secondary" label={t('settings.profiles')} onPress={() => open('/profiles')} />
      <Button testID="open-settings" tone="secondary" label={t('settings.title')} onPress={() => open('/settings')} />
    </Screen>
  );
}
