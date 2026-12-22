import { useTranslation } from 'react-i18next';

import { AppText, Screen } from '../../ui/components';

/** Placeholder until its phase is built (see docs/SPEC.md §19). */
export default function Phrases() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title">{t('tabs.phrases')}</AppText>
      <AppText variant="muted">{t('common.comingSoon')}</AppText>
    </Screen>
  );
}
