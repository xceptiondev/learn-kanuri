import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useProfiles } from '../profiles/ProfileContext';
import { AppText, PageHero, Screen } from '../ui/components';
import { StoryList } from '../ui/stories/StoryList';

export default function Stories() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  return (
    <Screen hero={<PageHero title={t('stories.title')} subtitle={t('stories.subtitle')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      <StoryList profileId={active?.id ?? null} kids={active?.mode === 'kids'} />
      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
