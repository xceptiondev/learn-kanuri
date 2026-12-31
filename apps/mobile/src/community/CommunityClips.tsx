import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { EyeOff, Flag, Mic, MoreHorizontal, Pause, UserX, Volume2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useAccount } from '../account/AccountContext';
import { useProfiles } from '../profiles/ProfileContext';
import { AppText, Button, Card } from '../ui/components';
import { usePalette } from '../ui/theme';
import { blockContributor, type CommunityClip, listClips, REPORT_REASONS, type ReportReason, reportClip } from './api';
import { hiddenClipIds, hideClip } from './hidden';

function ClipRow({
  clip,
  index,
  canReport,
  onReport,
  onHide,
  onBlock,
}: {
  clip: CommunityClip;
  index: number;
  canReport: boolean;
  onReport: (reason: ReportReason) => void;
  onHide: () => void;
  onBlock: () => void;
}) {
  const { t } = useTranslation();
  const p = usePalette();
  const player = useAudioPlayer({ uri: clip.url });
  const status = useAudioPlayerStatus(player);
  const [menu, setMenu] = useState<'closed' | 'open' | 'report'>('closed');
  const who = clip.credit ? t('community.recordedBy', { name: clip.credit }) : t('community.recordedAnon', { n: index + 1 });

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    await player.seekTo(0);
    player.play();
  };

  return (
    <View className="gap-2 py-1" testID={`clip-${clip.id}`}>
      <View className="flex-row items-center gap-3">
        <Pressable
          testID={`clip-play-${clip.id}`}
          accessibilityRole="button"
          accessibilityLabel={status.playing ? t('audio.stop') : t('community.play', { who })}
          onPress={() => void toggle()}
          className="h-12 w-12 items-center justify-center rounded-full bg-indigo-600 dark:bg-gold-500"
        >
          {status.playing ? <Pause size={22} color="#fff" /> : <Volume2 size={22} color="#fff" />}
        </Pressable>
        <AppText className="flex-1">{who}</AppText>
        <Pressable
          testID={`clip-more-${clip.id}`}
          accessibilityRole="button"
          accessibilityLabel={t('community.more')}
          onPress={() => setMenu((m) => (m === 'closed' ? 'open' : 'closed'))}
          hitSlop={8}
          className="h-12 w-12 items-center justify-center"
        >
          <MoreHorizontal size={22} color={p.textMuted} />
        </Pressable>
      </View>
      {menu === 'open' ? (
        <View className="gap-2">
          {canReport ? (
            <Button testID={`clip-report-${clip.id}`} tone="secondary" icon={Flag} label={t('community.report')} onPress={() => setMenu('report')} />
          ) : null}
          <Button testID={`clip-hide-${clip.id}`} tone="secondary" icon={EyeOff} label={t('community.hide')} onPress={onHide} />
          {canReport ? (
            <Button testID={`clip-block-${clip.id}`} tone="secondary" icon={UserX} label={t('community.block')} onPress={onBlock} />
          ) : null}
        </View>
      ) : null}
      {menu === 'report' ? (
        <View className="gap-2">
          <AppText variant="small">{t('community.reportWhy')}</AppText>
          {REPORT_REASONS.map((r) => (
            <Button key={r} testID={`report-${r}`} tone="secondary" label={t(`community.reasons.${r}`)} onPress={() => onReport(r)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Approved recordings from the community for one word, and a way to add one.
 * Not shown in Kids mode, in builds without a backend, or when offline.
 */
export function CommunityClips({ entryId, kanuriReady }: { entryId: string; kanuriReady: boolean }) {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { active } = useProfiles();
  const account = useAccount();
  const [clips, setClips] = useState<CommunityClip[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const client = account.client;
  const show = client !== null && active !== null && active.ageBand !== 'kids';
  const signedInHere = account.userId !== null && account.linkedProfileId === active?.id;

  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!show || !client || !active) return;
    let alive = true;
    Promise.all([listClips(client, entryId), hiddenClipIds(db, active.id)])
      .then(([list, hidden]) => alive && setClips(list.filter((c) => !hidden.has(c.id))))
      .catch(() => alive && setClips([])); // offline: the app's own recording above still works
    return () => {
      alive = false;
    };
  }, [show, client, active, entryId, db, version]);

  if (!show) return null;

  const act = async (task: () => Promise<void>, done: string) => {
    try {
      await task();
      setNotice(done);
      setVersion((v) => v + 1);
    } catch {
      setNotice(t('community.actionFailed'));
    }
  };

  return (
    <Card testID="community-clips">
      <AppText variant="small">{t('community.title')}</AppText>
      {clips && clips.length > 0 ? (
        clips.map((c, i) => (
          <ClipRow
            key={c.id}
            clip={c}
            index={i}
            canReport={signedInHere}
            onReport={(reason) =>
              void act(async () => {
                if (client && account.userId) await reportClip(client, account.userId, c.id, reason);
              }, t('community.reported'))
            }
            onHide={() => void act(async () => active && (await hideClip(db, active.id, c.id)), t('community.hidden'))}
            onBlock={() => void act(async () => client && (await blockContributor(client, c.id)), t('community.blocked'))}
          />
        ))
      ) : clips ? (
        <AppText variant="muted" testID="community-empty">
          {t('community.none')}
        </AppText>
      ) : null}
      {notice ? (
        <AppText variant="muted" accessibilityLiveRegion="polite" testID="community-notice">
          {notice}
        </AppText>
      ) : null}
      {active?.ageBand === 'adult' && (kanuriReady || signedInHere) ? (
        <Button
          testID="record-word"
          tone="secondary"
          icon={Mic}
          label={t('community.recordThis')}
          onPress={() => router.push({ pathname: '/record/[id]', params: { id: entryId } })}
        />
      ) : null}
    </Card>
  );
}
