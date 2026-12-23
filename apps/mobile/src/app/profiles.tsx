import { Redirect, router, useFocusEffect } from 'expo-router';
import { Check, Settings, Trash, UserPlus } from 'lucide-react-native';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, Text, View } from 'react-native';

import { goHome } from '../profiles/guards';
import { useProfiles } from '../profiles/ProfileContext';
import { MAX_PROFILES } from '../profiles/repo';
import { lockGate } from '../profiles/session';
import { useGateRedirect } from '../profiles/useGuard';
import { avatarGlyph } from '../ui/avatar';
import { AppText, Button, ListGroup, ListRow, PageHero, Screen } from '../ui/components';
import { colors, usePalette } from '../ui/theme';

/** Learners on this phone. Guarded by the parent gate when a child profile is active. */
export default function Profiles() {
  const { t } = useTranslation();
  const p = usePalette();
  const { profiles, active, activate, remove, addingLearner, setAddingLearner } = useProfiles();
  const redirect = useGateRedirect('/profiles');
  const pendingAdd = useRef(false);

  // Navigate only once the onboarding screens are unlocked (state committed).
  useEffect(() => {
    if (pendingAdd.current && addingLearner) {
      pendingAdd.current = false;
      router.push('/onboarding/age');
    }
  }, [addingLearner]);

  // Coming back here (e.g. Back from "add a learner") closes the add flow.
  useFocusEffect(
    useCallback(() => {
      setAddingLearner(false);
    }, [setAddingLearner]),
  );

  if (redirect) return <Redirect href={redirect} />;

  const switchTo = async (id: string) => {
    await activate(id);
    lockGate();
    const next = profiles.find((x) => x.id === id);
    if (next) goHome(next);
  };

  const addLearner = () => {
    pendingAdd.current = true;
    setAddingLearner(true);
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
          const left = profiles.filter((x) => x.id !== id);
          if (left[0]) goHome(left[0]);
        },
      },
    ]);
  };

  return (
    <Screen hero={<PageHero title={t('profiles.title')} subtitle={t('profiles.subtitle')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      <View className="gap-3">
        {profiles.map((x) => {
          const current = x.id === active?.id;
          return (
            <View
              key={x.id}
              className={`flex-row items-center gap-3 rounded-3xl border-2 bg-white p-3 dark:bg-indigo-800 ${
                current ? 'border-gold-500' : 'border-sand-200 dark:border-indigo-700'
              }`}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('profiles.switchTo', { name: x.nickname })}
                accessibilityState={{ selected: current }}
                onPress={() => void switchTo(x.id)}
                className="min-h-[56px] flex-1 flex-row items-center gap-3"
              >
                <View className="h-14 w-14 items-center justify-center rounded-full bg-sand-100 dark:bg-indigo-700">
                  <Text className="text-3xl" accessibilityElementsHidden importantForAccessibility="no">
                    {avatarGlyph(x.avatar)}
                  </Text>
                </View>
                <View className="flex-1">
                  <AppText variant="heading" className="text-lg">
                    {x.nickname}
                  </AppText>
                  <AppText variant="small">{t(`groups.${x.mode}`)}</AppText>
                </View>
                {current ? (
                  <View className="flex-row items-center gap-1 rounded-full bg-gold-500 px-2 py-1">
                    <Check size={14} color={colors.indigo950} />
                    <Text maxFontSizeMultiplier={1.5} className="font-semibold text-xs text-indigo-950">
                      {t('profiles.current')}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('profiles.delete')}: ${x.nickname}`}
                onPress={() => confirmRemove(x.id, x.nickname)}
                className="h-12 w-12 items-center justify-center rounded-full active:bg-sand-100 dark:active:bg-indigo-700"
              >
                <Trash size={20} color={p.scheme === 'dark' ? colors.gold400 : colors.clay600} />
              </Pressable>
            </View>
          );
        })}
      </View>

      {profiles.length < MAX_PROFILES ? (
        <Button testID="add-profile" icon={UserPlus} label={t('profiles.add')} onPress={addLearner} />
      ) : (
        <AppText variant="muted">{t('profiles.limit')}</AppText>
      )}

      <ListGroup>
        <ListRow icon={Settings} title={t('settings.title')} onPress={() => router.push('/settings')} />
      </ListGroup>
    </Screen>
  );
}
