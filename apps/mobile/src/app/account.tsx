import { router } from 'expo-router';
import { Check, CloudOff, Download, KeyRound, Link2, LogOut, Mail, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Share, TextInput, View } from 'react-native';

import { useAccount } from '../account/AccountContext';
import { CodeSchema, EmailSchema } from '../account/service';
import { openLegal } from '../legal/links';
import { useProfiles } from '../profiles/ProfileContext';
import { AppText, Button, Card, ListGroup, ListRow, PageHero, Screen, SectionTitle } from '../ui/components';
import { usePalette } from '../ui/theme';

const inputClass =
  'min-h-[56px] rounded-2xl border-2 border-sand-200 bg-sand-50 px-4 text-lg text-ink dark:border-indigo-700 dark:bg-indigo-900 dark:text-sand-50';

function CheckRow({ checked, onToggle, label, testID }: { checked: boolean; onToggle: () => void; label: string; testID: string }) {
  const p = usePalette();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onToggle}
      className="min-h-[48px] flex-row items-center gap-3"
    >
      <View
        className={`h-7 w-7 items-center justify-center rounded-lg border-2 ${checked ? 'border-indigo-600 bg-indigo-600 dark:border-gold-500 dark:bg-gold-500' : 'border-sand-300 dark:border-indigo-600'}`}
      >
        {checked ? <Check size={18} color={p.scheme === 'dark' ? '#1b1740' : '#ffffff'} strokeWidth={3} /> : null}
      </View>
      <AppText className="flex-1">{label}</AppText>
    </Pressable>
  );
}

function Notice({ children, testID }: { children: string; testID?: string }) {
  return (
    <AppText testID={testID} accessibilityLiveRegion="polite" variant="muted" className="text-center">
      {children}
    </AppText>
  );
}

export default function AccountScreen() {
  const { t, i18n } = useTranslation();
  const p = usePalette();
  const { active, profiles } = useProfiles();
  const account = useAccount();
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const hero = <PageHero title={t('account.title')} onBack={() => router.back()} backLabel={t('common.back')} />;

  const guarded = async (task: () => Promise<void>, failure: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch {
      setMessage(failure);
    } finally {
      setBusy(false);
    }
  };

  if (!account.available) {
    return (
      <Screen hero={hero}>
        <Card>
          <View className="items-center gap-3">
            <CloudOff size={32} color={p.textMuted} />
            <Notice testID="account-unavailable">{t('account.unavailable')}</Notice>
          </View>
        </Card>
      </Screen>
    );
  }

  if (!active || active.ageBand !== 'adult') {
    return (
      <Screen hero={hero}>
        <Card>
          <View className="items-center gap-3">
            <ShieldCheck size={32} color={p.accent} />
            <Notice testID="account-adults-only">{t('account.adultsOnly')}</Notice>
          </View>
        </Card>
      </Screen>
    );
  }

  const signedIn = account.userId !== null;
  const linkedHere = signedIn && account.linkedProfileId === active.id;

  if (signedIn && !linkedHere) {
    return (
      <Screen hero={hero}>
        <Card>
          <Notice testID="account-other-learner">{t('account.otherLearner')}</Notice>
        </Card>
      </Screen>
    );
  }

  if (linkedHere) {
    const when = account.lastSync
      ? new Date(account.lastSync).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
      : null;
    const statusText =
      account.status === 'syncing'
        ? t('account.syncing')
        : account.status === 'error'
          ? t('account.syncError')
          : account.status === 'done'
            ? t('account.syncDone')
            : null;
    const name = profiles.find((x) => x.id === account.linkedProfileId)?.nickname ?? '';

    const download = () =>
      guarded(async () => {
        const json = await account.exportData();
        await Share.share({ title: t('account.download'), message: json });
      }, t('account.errorGeneric'));

    return (
      <Screen hero={hero}>
        <Card testID="account-status">
          <AppText variant="heading" className="text-lg">
            {t('account.signedInAs', { email: account.email ?? '' })}
          </AppText>
          <AppText variant="muted">{t('account.linkedTo', { name })}</AppText>
          <AppText variant="small" testID="account-last-sync">
            {when ? t('account.lastSync', { when }) : t('account.neverSynced')}
          </AppText>
          {statusText ? <Notice testID="account-sync-status">{statusText}</Notice> : null}
        </Card>
        <Button
          testID="account-sync"
          icon={RefreshCw}
          label={account.status === 'syncing' ? t('account.syncing') : t('account.syncNow')}
          disabled={account.status === 'syncing'}
          onPress={() => void account.syncNow()}
        />

        <SectionTitle>{t('account.whatTitle')}</SectionTitle>
        <ListGroup>
          <ListRow testID="account-download" icon={Download} title={t('account.download')} subtitle={t('account.downloadSub')} onPress={() => void download()} />
          <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />
          <ListRow
            testID="account-signout"
            icon={LogOut}
            tone="gold"
            title={t('account.signOut')}
            subtitle={t('account.signOutSub')}
            onPress={() => void guarded(account.signOut, t('account.errorGeneric'))}
          />
          <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />
          <ListRow
            testID="account-delete"
            icon={Trash2}
            tone="clay"
            title={t('account.delete')}
            subtitle={t('account.deleteSub')}
            onPress={() => setConfirmDelete(true)}
          />
        </ListGroup>

        {confirmDelete ? (
          <Card testID="account-delete-confirm">
            <AppText variant="heading" className="text-lg">
              {t('account.deleteTitle')}
            </AppText>
            <AppText variant="muted">{t('account.deleteBody')}</AppText>
            <Button
              testID="account-delete-yes"
              tone="danger"
              icon={Trash2}
              label={t('account.deleteConfirm')}
              disabled={busy}
              onPress={() =>
                void guarded(async () => {
                  await account.deleteAccount();
                  setConfirmDelete(false);
                  setMessage(t('account.deleted'));
                }, t('account.errorGeneric'))
              }
            />
            <Button tone="secondary" label={t('common.cancel')} onPress={() => setConfirmDelete(false)} />
          </Card>
        ) : null}
        {message ? <Notice testID="account-message">{message}</Notice> : null}
      </Screen>
    );
  }

  // Not signed in: explain, confirm 18+, then sign in with an emailed code (no passwords).
  const emailOk = EmailSchema.safeParse(email.trim()).success;
  const sendCode = () =>
    guarded(async () => {
      await account.requestCode(email);
      setStep('code');
    }, t('account.errorSend'));
  const verify = () =>
    guarded(async () => {
      await account.verifyCode(email, code, active.id);
      setCode('');
      setStep('email'); // ready for a later sign-in after sign-out
    }, t('account.errorCode'));
  const verifyWithLink = () =>
    guarded(async () => {
      await account.verifyLink(link, active.id);
      setLink('');
      setStep('email');
    }, t('account.errorLink'));

  return (
    <Screen hero={hero}>
      {message ? <Notice testID="account-message">{message}</Notice> : null}
      <Card>
        <AppText>{t('account.intro')}</AppText>
        <AppText variant="heading" className="text-lg">
          {t('account.whatTitle')}
        </AppText>
        <AppText variant="muted">{t('account.what')}</AppText>
        <AppText variant="heading" className="text-lg">
          {t('account.whereTitle')}
        </AppText>
        <AppText variant="muted">{t('account.where')}</AppText>
        <Pressable testID="account-privacy-link" accessibilityRole="link" accessibilityLabel={t('legal.readPrivacy')} onPress={() => void openLegal('privacy')} className="min-h-[44px] justify-center">
          <AppText className="font-bold text-indigo-700 underline dark:text-gold-400">{t('legal.readPrivacy')}</AppText>
        </Pressable>
      </Card>

      {step === 'email' ? (
        <Card>
          <CheckRow testID="account-adult" checked={adult} onToggle={() => setAdult((v) => !v)} label={t('account.confirmAdult')} />
          <CheckRow testID="account-agree" checked={agree} onToggle={() => setAgree((v) => !v)} label={t('account.confirmNotice')} />
          <TextInput
            testID="account-email"
            accessibilityLabel={t('account.email')}
            placeholder={t('account.email')}
            placeholderTextColor={p.placeholder}
            value={email}
            onChangeText={(v) => setEmail(v.slice(0, 254))}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            className={inputClass}
          />
          {email.length > 3 && !emailOk ? <AppText variant="small">{t('account.errorEmail')}</AppText> : null}
          <Button
            testID="account-send"
            icon={Mail}
            label={t('account.sendCode')}
            disabled={busy || !adult || !agree || !emailOk}
            onPress={() => void sendCode()}
          />
        </Card>
      ) : (
        <Card>
          <Notice testID="account-code-sent">{t('account.codeSent', { email: email.trim() })}</Notice>
          <TextInput
            testID="account-code"
            accessibilityLabel={t('account.code')}
            placeholder={t('account.code')}
            placeholderTextColor={p.placeholder}
            value={code}
            onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 10))}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            className={`${inputClass} text-center font-bold text-2xl tracking-widest`}
          />
          <Button
            testID="account-verify"
            icon={KeyRound}
            label={t('account.verify')}
            disabled={busy || !CodeSchema.safeParse(code).success}
            onPress={() => void verify()}
          />
          <AppText variant="heading" className="pt-2 text-base">
            {t('account.linkTitle')}
          </AppText>
          <AppText variant="muted">{t('account.linkHelp')}</AppText>
          <TextInput
            testID="account-link"
            accessibilityLabel={t('account.linkLabel')}
            placeholder={t('account.linkLabel')}
            placeholderTextColor={p.placeholder}
            value={link}
            onChangeText={(v) => setLink(v.slice(0, 2000))}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            className={inputClass}
          />
          <Button
            testID="account-verify-link"
            tone="secondary"
            icon={Link2}
            label={t('account.linkButton')}
            disabled={busy || link.trim().length < 20}
            onPress={() => void verifyWithLink()}
          />
          <Button
            tone="secondary"
            label={t('account.changeEmail')}
            onPress={() => {
              setStep('email');
              setCode('');
              setMessage(null);
            }}
          />
        </Card>
      )}
    </Screen>
  );
}
