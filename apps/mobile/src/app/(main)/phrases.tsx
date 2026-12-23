import { MessageCircle } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { EmptyState, PageHero, Screen } from '../../ui/components';

/** Placeholder until its phase is built (see docs/SPEC.md §19): explains what's coming. */
export default function Phrases() {
  const { t } = useTranslation();
  return (
    <Screen hero={<PageHero title={t('phrases.title')} subtitle={t('phrases.subtitle')} />}>
      <EmptyState
        icon={MessageCircle}
        tone="green"
        title={t('phrases.emptyTitle')}
        body={t('phrases.emptyBody')}
        points={[t('phrases.point1'), t('phrases.point2'), t('phrases.point3')]}
      />
    </Screen>
  );
}
