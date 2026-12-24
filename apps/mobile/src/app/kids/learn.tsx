import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useLearning } from '../../learning/useLearning';
import { useProfiles } from '../../profiles/ProfileContext';
import { PageHero, Screen } from '../../ui/components';
import { LessonMap } from '../../ui/learning/LessonMap';

/** Kids: the same lesson path, words only, big buttons, no levels or numbers to worry about. */
export default function KidsLearn() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  const learning = useLearning(active);
  return (
    <Screen hero={<PageHero title={t('kids.learnTitle')} subtitle={t('kids.learnSub')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      {learning.ready ? <LessonMap learning={learning} kids /> : null}
    </Screen>
  );
}
