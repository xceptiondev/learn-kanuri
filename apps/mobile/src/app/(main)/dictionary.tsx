import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SearchX, Search, Star, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { categoriesWith, type Entry, findEntries, RESULT_LIMIT } from '../../content/entries';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, EmptyState, ListGroup, PageHero, Screen } from '../../ui/components';
import { Divider, EntryRow } from '../../ui/EntryRow';
import { usePalette } from '../../ui/theme';

type Filter = { kind: 'all' } | { kind: 'saved' } | { kind: 'category'; category: string };

export default function Dictionary() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const p = usePalette();
  const { active } = useProfiles();
  const params = useLocalSearchParams<{ saved?: string }>();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(params.saved === '1' ? { kind: 'saved' } : { kind: 'all' });
  const [categories, setCategories] = useState<string[]>([]);
  const [results, setResults] = useState<Entry[] | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // Opened again from Profile → Saved words while already mounted: switch to Saved.
  const [seenSavedParam, setSeenSavedParam] = useState(params.saved);
  if (params.saved !== seenSavedParam) {
    setSeenSavedParam(params.saved);
    if (params.saved === '1') setFilter({ kind: 'saved' });
  }

  // Wait a moment after typing stops before searching.
  useEffect(() => {
    const id = setTimeout(() => setQuery(text), 150);
    return () => clearTimeout(id);
  }, [text]);

  const load = useCallback(async () => {
    const searching = query.trim() !== '';
    const [rows, cats, saved] = await Promise.all([
      findEntries(db, {
        text: query,
        kind: searching || filter.kind === 'saved' ? undefined : 'word',
        category: filter.kind === 'category' ? filter.category : null,
        savedBy: filter.kind === 'saved' ? (active?.id ?? null) : null,
      }),
      categoriesWith(db, 'word'),
      active ? findEntries(db, { savedBy: active.id }) : Promise.resolve([]),
    ]);
    setResults(rows);
    setCategories(cats);
    setSavedIds(new Set(saved.map((e) => e.id)));
  }, [db, query, filter, active]);

  // Reload on focus too, so a word saved on its page shows its star here.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const chip = (key: string, label: string, selected: boolean, onPress: () => void, icon?: React.ReactNode) => (
    <Pressable
      key={key}
      testID={`chip-${key}`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      className={`min-h-[40px] flex-row items-center gap-1 rounded-full border px-4 ${
        selected ? 'border-gold-500 bg-indigo-600' : 'border-sand-200 bg-white dark:border-indigo-700 dark:bg-indigo-800'
      }`}
    >
      {icon}
      <Text maxFontSizeMultiplier={1.4} className={`font-semibold text-sm ${selected ? 'text-sand-50' : 'text-ink dark:text-sand-50'}`}>
        {label}
      </Text>
    </Pressable>
  );

  const searching = query.trim() !== '';
  return (
    <Screen hero={<PageHero title={t('dictionary.title')} subtitle={t('dictionary.subtitle')} />}>
      <View className="min-h-[56px] flex-row items-center gap-2 rounded-2xl border-2 border-sand-200 bg-white px-4 dark:border-indigo-700 dark:bg-indigo-800">
        <Search size={20} color={p.textMuted} />
        <TextInput
          testID="dictionary-search"
          accessibilityLabel={t('dictionary.searchLabel')}
          placeholder={t('dictionary.searchPlaceholder')}
          placeholderTextColor={p.placeholder}
          value={text}
          onChangeText={(v) => setText(v.slice(0, 80))}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          importantForAutofill="no"
          returnKeyType="search"
          className="min-h-[52px] flex-1 font-sans text-lg text-ink dark:text-sand-50"
        />
        {text ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('dictionary.clear')} onPress={() => setText('')} hitSlop={10}>
            <X size={20} color={p.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {chip('all', t('dictionary.all'), filter.kind === 'all', () => setFilter({ kind: 'all' }))}
        {active
          ? chip('saved', t('dictionary.saved'), filter.kind === 'saved', () => setFilter({ kind: 'saved' }), (
              <Star size={14} color={filter.kind === 'saved' ? '#FBF7F0' : p.textMuted} />
            ))
          : null}
        {categories.map((c) =>
          chip(c, t(`categories.${c}`, { defaultValue: c }), filter.kind === 'category' && filter.category === c, () =>
            setFilter({ kind: 'category', category: c }),
          ),
        )}
      </ScrollView>

      {results === null ? null : results.length === 0 ? (
        <EmptyState
          icon={filter.kind === 'saved' && !searching ? Star : SearchX}
          tone="gold"
          title={filter.kind === 'saved' && !searching ? t('dictionary.noSavedTitle') : t('dictionary.noResultsTitle')}
          body={filter.kind === 'saved' && !searching ? t('dictionary.noSavedBody') : t('dictionary.noResultsBody')}
        />
      ) : (
        <>
          <AppText variant="small" accessibilityLiveRegion="polite">
            {results.length >= RESULT_LIMIT ? t('dictionary.firstResults', { count: RESULT_LIMIT }) : t('dictionary.count', { count: results.length })}
          </AppText>
          <ListGroup>
            {results.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <EntryRow entry={e} saved={savedIds.has(e.id)} />
              </View>
            ))}
          </ListGroup>
        </>
      )}

      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
