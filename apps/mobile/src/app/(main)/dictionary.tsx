import { BookA } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { EmptyState, PageHero, Screen } from '../../ui/components';

/** Placeholder until its phase is built (see docs/SPEC.md §19): explains what's coming. */
export default function Dictionary() {
  const { t } = useTranslation();
  return (
    <Screen hero={<PageHero title={t('dictionary.title')} subtitle={t('dictionary.subtitle')} />}>
      <EmptyState
        icon={BookA}
        tone="gold"
        title={t('dictionary.emptyTitle')}
        body={t('dictionary.emptyBody')}
        points={[t('dictionary.point1'), t('dictionary.point2'), t('dictionary.point3')]}
      />
    </Screen>
  );
}
