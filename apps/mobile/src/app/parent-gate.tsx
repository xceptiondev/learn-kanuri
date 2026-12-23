import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from 'react-native';

import { safeGateDestination } from '../profiles/guards';
import { checkAnswer, createChallenge, type GateState, initialGateState } from '../profiles/parentGate';
import { unlockGate } from '../profiles/session';
import { secureRandomInt } from '../security/random';
import { Lock } from 'lucide-react-native';

import { AppText, Button, Card, PageHero, Screen } from '../ui/components';
import { usePalette } from '../ui/theme';

/**
 * Parent gate. `next` comes from route params, which a deep link could set,
 * so it is checked against an allow-list before navigating anywhere.
 */
export default function ParentGate() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ next?: string }>();
  const destination = safeGateDestination(params.next) ?? '/settings';
  const [challenge, setChallenge] = useState(() => createChallenge(secureRandomInt));
  const [answer, setAnswer] = useState('');
  const [gate, setGate] = useState<GateState>(initialGateState);
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(0); // updated on submit and by the cooldown timer
  const p = usePalette();

  const locked = gate.lockedUntil !== null && now < gate.lockedUntil;
  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [locked]);

  const submit = () => {
    const result = checkAnswer(challenge, answer, gate, Date.now());
    setAnswer('');
    if (result.status === 'passed') {
      unlockGate();
      router.replace(destination);
      return;
    }
    setGate(result.state);
    setChallenge(createChallenge(secureRandomInt)); // new question after every miss
    setNow(Date.now());
    setMessage(
      result.status === 'locked' ? t('gate.locked', { seconds: Math.ceil(result.retryInMs / 1000) }) : t('gate.wrong'),
    );
  };

  return (
    <Screen hero={<PageHero title={t('gate.title')} subtitle={t('gate.body')} onBack={() => router.back()} backLabel={t('common.cancel')} />}>
      <Card>
        <AppText variant="heading" testID="gate-question" className="text-center text-2xl">
          {t('gate.question', { a: challenge.words[0], b: challenge.words[1] })}
        </AppText>
        <TextInput
          testID="gate-answer"
          accessibilityLabel={t('gate.answerLabel')}
          placeholder={t('gate.answerLabel')}
          placeholderTextColor={p.placeholder}
          value={answer}
          onChangeText={(v) => setAnswer(v.replace(/[^0-9]/g, '').slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          editable={!locked}
          autoComplete="off"
          importantForAutofill="no"
          onSubmitEditing={submit}
          className="min-h-[64px] rounded-2xl border-2 border-sand-200 bg-sand-50 px-4 text-center font-bold text-3xl text-ink dark:border-indigo-700 dark:bg-indigo-900 dark:text-sand-50"
        />
        {message ? (
          <AppText accessibilityLiveRegion="assertive" className="text-center text-clay-600 dark:text-gold-400">
            {locked ? t('gate.locked', { seconds: Math.max(1, Math.ceil(((gate.lockedUntil ?? now) - now) / 1000)) }) : message}
          </AppText>
        ) : null}
      </Card>
      <Button testID="gate-check" icon={Lock} label={t('gate.check')} onPress={submit} disabled={locked || answer.length === 0} />
    </Screen>
  );
}
