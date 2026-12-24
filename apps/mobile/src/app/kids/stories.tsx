import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useProfiles } from '../../profiles/ProfileContext';
import { PageHero, Screen } from '../../ui/components';
import { StoryList } from '../../ui/stories/StoryList';

export default function KidsStories() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  return (
    <Screen hero={<PageHero title={t('stories.title')} subtitle={t('kids.storiesSub')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      <StoryList profileId={active?.id ?? null} kids />
    </Screen>
  );
}
