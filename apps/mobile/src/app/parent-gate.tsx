import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from 'react-native';

import { safeGateDestination } from '../profiles/guards';
import { checkAnswer, createChallenge, type GateState, initialGateState } from '../profiles/parentGate';
import { unlockGate } from '../profiles/session';
import { secureRandomInt } from '../security/random';
import { AppText, Button, Screen } from '../ui/components';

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
    <Screen>
      <AppText variant="title">{t('gate.title')}</AppText>
      <AppText variant="muted">{t('gate.body')}</AppText>
      <AppText variant="heading" testID="gate-question">
        {t('gate.question', { a: challenge.words[0], b: challenge.words[1] })}
      </AppText>
      <TextInput
        testID="gate-answer"
        accessibilityLabel={t('gate.answerLabel')}
        placeholder={t('gate.answerLabel')}
        value={answer}
        onChangeText={(v) => setAnswer(v.replace(/[^0-9]/g, '').slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        editable={!locked}
        autoComplete="off"
        importantForAutofill="no"
        onSubmitEditing={submit}
        className="min-h-[56px] rounded-2xl border-2 border-sand-200 bg-white px-4 text-2xl text-ink"
      />
      {message ? (
        <AppText accessibilityLiveRegion="assertive" className="text-clay-600">
          {locked ? t('gate.locked', { seconds: Math.max(1, Math.ceil(((gate.lockedUntil ?? now) - now) / 1000)) }) : message}
        </AppText>
      ) : null}
      <Button testID="gate-check" label={t('gate.check')} onPress={submit} disabled={locked || answer.length === 0} />
      <Button tone="secondary" label={t('common.cancel')} onPress={() => router.back()} />
    </Screen>
  );
}
