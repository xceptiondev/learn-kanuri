import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, Text, View } from 'react-native';

import { homeRouteFor } from '../profiles/guards';
import { useProfiles } from '../profiles/ProfileContext';
import { MAX_PROFILES } from '../profiles/repo';
import { lockGate } from '../profiles/session';
import { useGateRedirect } from '../profiles/useGuard';
import { avatarGlyph } from '../ui/avatar';
import { AppText, Button, Screen } from '../ui/components';

/** Learners on this phone. Guarded by the parent gate when a child profile is active. */
export default function Profiles() {
  const { t } = useTranslation();
  const { profiles, active, activate, remove } = useProfiles();
  const redirect = useGateRedirect('/profiles');
  if (redirect) return <Redirect href={redirect} />;

  const switchTo = async (id: string) => {
    await activate(id);
    lockGate();
    const p = profiles.find((x) => x.id === id);
    if (p) router.replace(homeRouteFor(p));
  };

  const confirmRemove = (id: string, name: string) => {
    Alert.alert(t('profiles.delete'), t('profiles.deleteConfirm', { name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profiles.delete'),
        style: 'destructive',
        onPress: async () => {
          await remove(id);
          lockGate();
          router.replace('/');
        },
      },
    ]);
  };

  return (
    <Screen>
      <AppText variant="title">{t('profiles.title')}</AppText>
      {profiles.map((p) => (
        <View key={p.id} className="flex-row items-center gap-3 rounded-3xl bg-sand-100 p-4">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profiles.switchTo', { name: p.nickname })}
            onPress={() => void switchTo(p.id)}
            className="min-h-[48px] flex-1 flex-row items-center gap-3"
          >
            <Text className="text-4xl" accessibilityElementsHidden importantForAccessibility="no">
              {avatarGlyph(p.avatar)}
            </Text>
            <View className="flex-1">
              <AppText variant="heading">{p.nickname}</AppText>
              <AppText variant="muted">
                {t(`groups.${p.mode}`)}
                {p.id === active?.id ? ` · ${t('profiles.current')}` : ''}
              </AppText>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('profiles.delete')}: ${p.nickname}`}
            onPress={() => confirmRemove(p.id, p.nickname)}
            className="min-h-[48px] min-w-[48px] items-center justify-center"
          >
            <Text className="text-2xl text-clay-600">✕</Text>
          </Pressable>
        </View>
      ))}
      {profiles.length < MAX_PROFILES ? (
        <Button testID="add-profile" label={t('profiles.add')} onPress={() => router.push('/onboarding/age')} />
      ) : (
        <AppText variant="muted">{t('profiles.limit')}</AppText>
      )}
      <Button tone="secondary" label={t('settings.title')} onPress={() => router.push('/settings')} />
    </Screen>
  );
}
