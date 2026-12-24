import { useTranslation } from 'react-i18next';

import { useLearning } from '../../learning/useLearning';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, PageHero, Screen } from '../../ui/components';
import { LessonMap } from '../../ui/learning/LessonMap';

/** Learn tab: level, today's review and the lesson path. */
export default function Learn() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  const learning = useLearning(active);
  return (
    <Screen hero={<PageHero title={t('learn.title')} subtitle={t('learn.subtitle')} />}>
      {learning.ready ? <LessonMap learning={learning} /> : null}
      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
