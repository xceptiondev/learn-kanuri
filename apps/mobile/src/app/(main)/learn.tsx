import { BookOpen } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { EmptyState, PageHero, Screen } from '../../ui/components';

/** Placeholder until its phase is built (see docs/SPEC.md §19): explains what's coming. */
export default function Learn() {
  const { t } = useTranslation();
  return (
    <Screen hero={<PageHero title={t('learn.title')} subtitle={t('learn.subtitle')} />}>
      <EmptyState
        icon={BookOpen}
        tone="indigo"
        title={t('learn.emptyTitle')}
        body={t('learn.emptyBody')}
        points={[t('learn.point1'), t('learn.point2'), t('learn.point3')]}
      />
    </Screen>
  );
}
