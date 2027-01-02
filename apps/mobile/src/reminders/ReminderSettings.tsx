import { useSQLiteContext } from 'expo-sqlite';
import { Bell, BellOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppText, Card } from '../ui/components';
import { usePalette } from '../ui/theme';
import { applyReminder, readReminder, REMINDER_TIMES, type ReminderSettings as Settings, type ReminderTime } from './reminders';

/** Daily practice reminder: off by default; the phone asks for permission only when it's turned on. */
export function ReminderSettings() {
  const { t } = useTranslation();
  const p = usePalette();
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void readReminder(db).then((s) => alive && setSettings(s));
    return () => {
      alive = false;
    };
  }, [db]);

  if (!settings) return null;

  const save = async (next: Settings) => {
    setNote(null);
    try {
      const result = await applyReminder(db, next, {
        title: t('reminder.title'),
        body: t('reminder.body'),
        channel: t('reminder.channel'),
      });
      if (result === 'denied') {
        setSettings({ ...next, enabled: false });
        setNote(t('reminder.denied'));
      } else {
        setSettings(next);
        setNote(next.enabled ? t('reminder.saved', { time: next.time }) : t('reminder.off'));
      }
    } catch {
      setNote(t('reminder.failed'));
    }
  };

  return (
    <Card testID="reminder-settings">
      <Pressable
        testID="reminder-toggle"
        accessibilityRole="switch"
        accessibilityState={{ checked: settings.enabled }}
        accessibilityLabel={t('reminder.toggle')}
        onPress={() => void save({ ...settings, enabled: !settings.enabled })}
        className="min-h-[48px] flex-row items-center gap-3"
      >
        {settings.enabled ? <Bell size={24} color={p.accent} /> : <BellOff size={24} color={p.textMuted} />}
        <View className="flex-1">
          <AppText variant="heading" className="text-lg">
            {t('reminder.toggle')}
          </AppText>
          <AppText variant="muted">{settings.enabled ? t('reminder.onAt', { time: settings.time }) : t('reminder.offSub')}</AppText>
        </View>
        <View
          className={`h-8 w-14 justify-center rounded-full px-1 ${settings.enabled ? 'items-end bg-indigo-600 dark:bg-gold-500' : 'items-start bg-sand-300 dark:bg-indigo-700'}`}
        >
          <View className="h-6 w-6 rounded-full bg-white" />
        </View>
      </Pressable>
      {settings.enabled ? (
        <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup" accessibilityLabel={t('reminder.timeLabel')}>
          {REMINDER_TIMES.map((time: ReminderTime) => {
            const chosen = settings.time === time;
            return (
              <Pressable
                key={time}
                testID={`reminder-time-${time}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                accessibilityLabel={t('reminder.at', { time })}
                onPress={() => void save({ ...settings, time })}
                className={`min-h-[48px] min-w-[76px] items-center justify-center rounded-2xl border-2 px-3 ${chosen ? 'border-indigo-600 bg-indigo-600 dark:border-gold-500 dark:bg-gold-500' : 'border-sand-200 dark:border-indigo-700'}`}
              >
                <AppText className={chosen ? 'font-bold text-white dark:text-indigo-950' : ''}>{time}</AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {note ? (
        <AppText variant="small" accessibilityLiveRegion="polite" testID="reminder-note">
          {note}
        </AppText>
      ) : null}
    </Card>
  );
}
