import { useTranslation } from 'react-i18next';

import { useWordOfDay } from '../../content/wordOfDay';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, Card, Screen } from '../../ui/components';

export default function Home() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  const { entry } = useWordOfDay();

  return (
    <Screen>
      <AppText variant="title">{t('home.greeting', { name: active?.nickname ?? '' })}</AppText>
      <Card>
        <AppText variant="muted">{t('home.wordOfDay')}</AppText>
        {entry ? (
          <>
            <AppText variant="kanuri">{entry.kanuri}</AppText>
            <AppText variant="body">{entry.english}</AppText>
            {entry.hausa ? <AppText variant="muted">{entry.hausa}</AppText> : null}
          </>
        ) : (
          <AppText variant="muted">{t('home.contentMissing')}</AppText>
        )}
      </Card>
      <AppText variant="muted">{t('common.placeholderNotice')}</AppText>
    </Screen>
  );
}
