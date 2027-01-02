import { randomUUID } from 'expo-crypto';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check, Mic, Pause, RotateCcw, Send, Square, Volume2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput, View } from 'react-native';

import { useAccount } from '../../account/AccountContext';
import {
  acceptAgreement,
  contributorStatus,
  type ContributorStatus,
  MAX_RECORDING_MS,
  MIN_RECORDING_MS,
  sendRecording,
} from '../../community/api';
import { kanuriOf } from '../../content/display';
import { openLegal } from '../../legal/links';
import { type Entry, getEntry } from '../../content/entries';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, Button, Card, PageHero, Screen } from '../../ui/components';
import { usePalette } from '../../ui/theme';

/** Small, speech-friendly AAC file: mono, 64 kbit/s (about 80 KB for 10 s). */
const RECORDING = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
  sampleRate: 44100,
  android: { extension: '.m4a', outputFormat: 'mpeg4' as const, audioEncoder: 'aac' as const },
};

const inputClass =
  'min-h-[56px] rounded-2xl border-2 border-sand-200 bg-sand-50 px-4 text-lg text-ink dark:border-indigo-700 dark:bg-indigo-900 dark:text-sand-50';

function Message({ testID, text, action }: { testID: string; text: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Card testID={testID}>
      <AppText className="text-center">{text}</AppText>
      {action ? <Button label={action.label} onPress={action.onPress} /> : null}
    </Card>
  );
}

export default function RecordScreen() {
  const { t } = useTranslation();
  const p = usePalette();
  const db = useSQLiteContext();
  const { active } = useProfiles();
  const account = useAccount();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [entry, setEntry] = useState<Entry | null | undefined>(undefined);
  const [status, setStatus] = useState<ContributorStatus | null | 'error'>(null);
  const [agree, setAgree] = useState(false);
  const [credit, setCredit] = useState('');
  const [phase, setPhase] = useState<'idle' | 'recording' | 'review' | 'sending' | 'sent'>('idle');
  const [lengthMs, setLengthMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useAudioRecorder(RECORDING);
  const rec = useAudioRecorderState(recorder, 250);
  const [uri, setUri] = useState<string | null>(null);
  const player = useAudioPlayer(uri ? { uri } : null);
  const playback = useAudioPlayerStatus(player);
  const stopping = useRef(false);

  const client = account.client;
  const userId = account.userId;
  const signedInHere = userId !== null && account.linkedProfileId === active?.id;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const safe = typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : '';
      const found = safe ? await getEntry(db, safe) : null;
      if (alive) setEntry(found);
    })();
    return () => {
      alive = false;
    };
  }, [db, id]);

  useEffect(() => {
    if (!client || !userId || !signedInHere) return;
    let alive = true;
    contributorStatus(client, userId)
      .then((s) => alive && setStatus(s))
      .catch(() => alive && setStatus('error'));
    return () => {
      alive = false;
    };
  }, [client, userId, signedInHere]);

  const stop = async () => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const ms = recorder.getStatus().durationMillis || rec.durationMillis;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setLengthMs(ms);
      setUri(recorder.uri);
      if (ms < MIN_RECORDING_MS) {
        setError(t('record.tooShort'));
        setPhase('idle');
      } else {
        setPhase('review');
      }
    } finally {
      stopping.current = false;
    }
  };

  // Stop on its own at the time limit.
  useEffect(() => {
    if (phase === 'recording' && rec.durationMillis >= MAX_RECORDING_MS) void stop();
  });

  const hero = <PageHero title={t('record.title')} onBack={() => router.back()} backLabel={t('common.back')} />;
  const goAccount = { label: t('account.title'), onPress: () => router.push('/account') };

  if (!client || !active || active.ageBand !== 'adult') {
    return <Screen hero={hero}>{<Message testID="record-adults" text={t('record.adultsOnly')} />}</Screen>;
  }
  if (!signedInHere) {
    return <Screen hero={hero}>{<Message testID="record-sign-in" text={t('record.signInFirst')} action={goAccount} />}</Screen>;
  }
  if (entry === undefined || status === null) return <Screen hero={hero}>{null}</Screen>;
  if (entry === null) return <Screen hero={hero}>{<Message testID="record-missing" text={t('entry.notFoundBody')} />}</Screen>;
  if (status === 'error') return <Screen hero={hero}>{<Message testID="record-offline" text={t('record.offline')} />}</Screen>;
  if (!status.uploadsOn) return <Screen hero={hero}>{<Message testID="record-paused" text={t('record.paused')} />}</Screen>;

  const kanuri = kanuriOf(entry);
  if (!kanuri && !status.isStaff) {
    return <Screen hero={hero}>{<Message testID="record-not-ready" text={t('record.notReady')} />}</Screen>;
  }

  const word = (
    <Card>
      <AppText variant="small">{t('record.sayThis')}</AppText>
      {kanuri ? (
        <AppText variant="kanuri" testID="record-kanuri">
          {kanuri}
        </AppText>
      ) : (
        <AppText variant="muted" className="italic">
          {t('record.staffTest')}
        </AppText>
      )}
      <AppText variant="muted">{entry.english}</AppText>
    </Card>
  );

  if (!status.agreed) {
    const accept = async () => {
      setError(null);
      try {
        await acceptAgreement(client, userId, credit.trim() ? credit : null);
        setStatus({ ...status, agreed: true, creditName: credit.trim() || status.creditName });
      } catch {
        setError(t('record.agreementFailed'));
      }
    };
    return (
      <Screen hero={hero}>
        <Card testID="record-agreement">
          <AppText variant="heading" className="text-lg">
            {t('record.agreementTitle')}
          </AppText>
          {(['a1', 'a2', 'a3', 'a4', 'a5'] as const).map((k) => (
            <AppText key={k} variant="muted">
              {`• ${t(`record.agreement.${k}`)}`}
            </AppText>
          ))}
          <Pressable testID="record-terms-link" accessibilityRole="link" accessibilityLabel={t('legal.readTerms')} onPress={() => void openLegal('terms')} className="min-h-[44px] justify-center">
            <AppText className="font-bold text-indigo-700 underline dark:text-gold-400">{t('legal.readTerms')}</AppText>
          </Pressable>
          <AppText variant="small" className="pt-2">
            {t('record.creditLabel')}
          </AppText>
          <TextInput
            testID="record-credit"
            accessibilityLabel={t('record.creditLabel')}
            placeholder={t('record.creditPlaceholder')}
            placeholderTextColor={p.placeholder}
            value={credit}
            onChangeText={(v) => setCredit(v.slice(0, 40))}
            className={inputClass}
          />
          <Pressable
            testID="record-agree"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agree }}
            accessibilityLabel={t('record.agreeLabel')}
            onPress={() => setAgree((v) => !v)}
            className="min-h-[48px] flex-row items-center gap-3"
          >
            <View
              className={`h-7 w-7 items-center justify-center rounded-lg border-2 ${agree ? 'border-indigo-600 bg-indigo-600 dark:border-gold-500 dark:bg-gold-500' : 'border-sand-300 dark:border-indigo-600'}`}
            >
              {agree ? <Check size={18} color="#fff" strokeWidth={3} /> : null}
            </View>
            <AppText className="flex-1">{t('record.agreeLabel')}</AppText>
          </Pressable>
          <Button testID="record-accept" label={t('record.accept')} disabled={!agree || credit.trim().length === 1} onPress={() => void accept()} />
          {error ? <AppText variant="small">{error}</AppText> : null}
        </Card>
      </Screen>
    );
  }

  if (phase === 'sent') {
    return (
      <Screen hero={hero}>
        <Message testID="record-sent" text={t('record.thanks')} action={{ label: t('common.back'), onPress: () => router.back() }} />
      </Screen>
    );
  }

  const start = async () => {
    setError(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError(t('record.micDenied'));
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setUri(null);
    setPhase('recording');
  };

  const send = async () => {
    if (!uri) return;
    setPhase('sending');
    setError(null);
    try {
      const bytes = await new File(uri).arrayBuffer();
      await sendRecording(client, {
        userId,
        entryId: entry.id,
        bytes,
        durationMs: lengthMs,
        credit: status.creditName !== null,
        newId: randomUUID,
      });
      setPhase('sent');
    } catch {
      setError(t('record.sendFailed'));
      setPhase('review');
    }
  };

  const seconds = Math.min(MAX_RECORDING_MS, phase === 'recording' ? rec.durationMillis : lengthMs) / 1000;

  return (
    <Screen hero={hero}>
      {word}
      <Card>
        <AppText variant="muted">{t('record.tips')}</AppText>
        <AppText variant="heading" className="text-center text-3xl" testID="record-timer" accessibilityLiveRegion="polite">
          {`${seconds.toFixed(1)} / ${MAX_RECORDING_MS / 1000}s`}
        </AppText>
        {phase === 'idle' ? <Button testID="record-start" icon={Mic} label={t('record.start')} onPress={() => void start()} /> : null}
        {phase === 'recording' ? <Button testID="record-stop" tone="danger" icon={Square} label={t('record.stop')} onPress={() => void stop()} /> : null}
        {phase === 'review' || phase === 'sending' ? (
          <>
            <Button
              testID="record-playback"
              tone="secondary"
              icon={playback.playing ? Pause : Volume2}
              label={playback.playing ? t('audio.stop') : t('record.listenBack')}
              onPress={() => {
                if (playback.playing) player.pause();
                else void player.seekTo(0).then(() => player.play());
              }}
            />
            <Button testID="record-again" tone="secondary" icon={RotateCcw} label={t('record.again')} onPress={() => setPhase('idle')} />
            <Button
              testID="record-send"
              icon={Send}
              label={phase === 'sending' ? t('record.sending') : t('record.send')}
              disabled={phase === 'sending'}
              onPress={() => void send()}
            />
          </>
        ) : null}
        {error ? (
          <AppText variant="small" testID="record-error" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
      </Card>
    </Screen>
  );
}
