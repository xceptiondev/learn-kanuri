import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { MessageCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CATEGORIES } from '../../content/categories';
import { type Entry, findEntries } from '../../content/entries';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, EmptyState, ListGroup, PageHero, Screen, SectionTitle } from '../../ui/components';
import { Divider, EntryRow } from '../../ui/EntryRow';

/** Phrasebook: everyday phrases grouped by situation, in the template's category order. */
export default function Phrases() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { active } = useProfiles();
  const [groups, setGroups] = useState<[string, Entry[]][] | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const [phrases, saved] = await Promise.all([
          findEntries(db, { kind: 'phrase' }),
          active ? findEntries(db, { savedBy: active.id }) : Promise.resolve([]),
        ]);
        const byCategory = new Map<string, Entry[]>();
        for (const e of phrases) {
          const key = e.category ?? 'other';
          byCategory.set(key, [...(byCategory.get(key) ?? []), e]);
        }
        const order = (c: string) => {
          const i = CATEGORIES.indexOf(c);
          return i < 0 ? CATEGORIES.length : i;
        };
        setGroups([...byCategory.entries()].sort((a, b) => order(a[0]) - order(b[0])));
        setSavedIds(new Set(saved.map((e) => e.id)));
      })();
    }, [db, active]),
  );

  return (
    <Screen hero={<PageHero title={t('phrases.title')} subtitle={t('phrases.subtitle')} />}>
      {groups === null ? null : groups.length === 0 ? (
        <EmptyState icon={MessageCircle} tone="green" title={t('phrases.noneTitle')} body={t('phrases.noneBody')} />
      ) : (
        groups.map(([category, entries]) => (
          <View key={category} className="gap-2">
            <SectionTitle>{t(`categories.${category}`, { defaultValue: category })}</SectionTitle>
            <ListGroup>
              {entries.map((e, i) => (
                <View key={e.id}>
                  {i > 0 ? <Divider /> : null}
                  <EntryRow entry={e} saved={savedIds.has(e.id)} />
                </View>
              ))}
            </ListGroup>
          </View>
        ))
      )}
      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
