import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SearchX, Star } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { audioSourceFor } from '../../audio/useListen';
import { CommunityClips } from '../../community/CommunityClips';
import { kanuriOf } from '../../content/display';
import { type Entry, getEntry, isSaved, toggleSaved } from '../../content/entries';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, Card, EmptyState, PageHero, Screen } from '../../ui/components';
import { ListenButton } from '../../ui/ListenButton';
import { colors } from '../../ui/theme';

/** One word or phrase: Kanuri, meanings, recording, example and note. */
export default function EntryScreen() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { active } = useProfiles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [entry, setEntry] = useState<Entry | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const safeId = typeof id === 'string' && id.length <= 64 ? id : '';
      const found = safeId ? await getEntry(db, safeId) : null;
      const isFav = found && active ? await isSaved(db, active.id, found.id) : false;
      if (alive) {
        setEntry(found);
        setSaved(isFav);
      }
    })();
    return () => {
      alive = false;
    };
  }, [db, id, active]);

  const onToggleSaved = async () => {
    if (!entry || !active) return;
    setSaved(await toggleSaved(db, active.id, entry.id));
  };

  const back = () => router.back();
  if (entry === undefined) return <Screen hero={<PageHero title="" onBack={back} backLabel={t('common.back')} />}>{null}</Screen>;
  if (entry === null) {
    return (
      <Screen hero={<PageHero title={t('entry.notFoundTitle')} onBack={back} backLabel={t('common.back')} />}>
        <EmptyState icon={SearchX} tone="gold" title={t('entry.notFoundTitle')} body={t('entry.notFoundBody')} />
      </Screen>
    );
  }

  const kanuri = kanuriOf(entry);
  const saveButton = active ? (
    <Pressable
      testID="save-entry"
      accessibilityRole="button"
      accessibilityLabel={saved ? t('entry.unsave') : t('entry.save')}
      accessibilityState={{ selected: saved }}
      onPress={() => void onToggleSaved()}
      hitSlop={8}
      className="h-12 w-12 items-center justify-center rounded-full active:bg-sand-50/15"
    >
      <Star size={26} color={colors.gold400} fill={saved ? colors.gold400 : 'transparent'} />
    </Pressable>
  ) : null;

  const chips = [
    entry.kind === 'phrase' ? t('entry.phrase') : null,
    entry.category ? t(`categories.${entry.category}`, { defaultValue: entry.category }) : null,
    entry.part_of_speech,
    entry.dialect,
  ].filter((c): c is string => Boolean(c));

  return (
    <Screen
      hero={
        <PageHero
          title={entry.english}
          subtitle={entry.kind === 'phrase' ? t('entry.phrase') : entry.kind === 'proverb' ? t('entry.proverb') : t('entry.word')}
          onBack={back}
          backLabel={t('common.back')}
          right={saveButton}
        />
      }
    >
      <Card>
        <AppText variant="small">{t('entry.inKanuri')}</AppText>
        {kanuri ? (
          <AppText variant="kanuri" testID="entry-kanuri" selectable>
            {kanuri}
          </AppText>
        ) : (
          <AppText variant="muted" className="italic" testID="entry-kanuri">
            {t('entry.kanuriPendingLong')}
          </AppText>
        )}
        {entry.kanuri_ajami ? <AppText variant="ajami">{entry.kanuri_ajami}</AppText> : null}
        <View className="mt-2">
          <ListenButton source={audioSourceFor(entry.audio)} word={kanuri ?? entry.english} />
        </View>
      </Card>

      <Card>
        <AppText variant="small">{t('entry.english')}</AppText>
        <AppText variant="heading">{entry.english}</AppText>
        <View className="my-1 h-px bg-sand-200 dark:bg-indigo-700" />
        <AppText variant="small">{t('entry.hausa')}</AppText>
        {entry.hausa ? (
          <AppText variant="heading">{entry.hausa}</AppText>
        ) : (
          <AppText variant="muted" className="italic">
            {t('entry.hausaPending')}
          </AppText>
        )}
      </Card>

      <CommunityClips entryId={entry.id} kanuriReady={kanuri !== null} />

      {entry.example_kanuri ? (
        <Card tinted>
          <AppText variant="small">{t('entry.example')}</AppText>
          <AppText variant="body" className="font-semibold" selectable>
            {entry.example_kanuri}
          </AppText>
          {entry.example_english ? <AppText variant="muted">{entry.example_english}</AppText> : null}
        </Card>
      ) : null}

      {entry.note ? (
        <Card tinted>
          <AppText variant="small">{entry.kind === 'proverb' ? t('proverbs.meaning') : t('entry.note')}</AppText>
          <AppText variant="body">{entry.note}</AppText>
        </Card>
      ) : null}

      {chips.length ? (
        <View className="flex-row flex-wrap gap-2">
          {chips.map((c) => (
            <View key={c} className="rounded-full bg-sand-100 px-3 py-1 dark:bg-indigo-700">
              <Text maxFontSizeMultiplier={1.5} className="font-semibold text-sm text-ink dark:text-sand-50">
                {c}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {kanuri ? null : (
        <AppText variant="small" className="text-center">
          {t('common.placeholderNotice')}
        </AppText>
      )}
    </Screen>
  );
}
