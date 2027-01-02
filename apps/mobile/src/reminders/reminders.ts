import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getSetting, setSetting } from '../db/schema';

type Db = Pick<SQLiteDatabase, 'getFirstAsync' | 'runAsync'>;

/**
 * An optional daily "time to practise" reminder, made and kept on this phone
 * (no server, no push service). Off until the person turns it on; the
 * notification permission is asked only then.
 */
export const REMINDER_ID = 'daily-practice';
const CHANNEL_ID = 'practice-reminders';
const KEY_ON = 'reminder.enabled';
const KEY_TIME = 'reminder.time';

/** Times offered in Settings (24-hour clock). */
export const REMINDER_TIMES = ['07:00', '12:00', '16:00', '19:00', '21:00'] as const;
export type ReminderTime = (typeof REMINDER_TIMES)[number];
export const DEFAULT_TIME: ReminderTime = '19:00';

export interface ReminderSettings {
  enabled: boolean;
  time: ReminderTime;
}

const isTime = (v: string | null): v is ReminderTime => (REMINDER_TIMES as readonly string[]).includes(v ?? '');

export async function readReminder(db: Db): Promise<ReminderSettings> {
  const [on, time] = await Promise.all([getSetting(db as SQLiteDatabase, KEY_ON), getSetting(db as SQLiteDatabase, KEY_TIME)]);
  return { enabled: on === 'true', time: isTime(time) ? time : DEFAULT_TIME };
}

export type ApplyResult = 'on' | 'off' | 'denied';

/**
 * Saves the choice and (re)schedules the reminder. Returns 'denied' if the
 * phone's notification permission was refused; the setting then stays off.
 */
export async function applyReminder(
  db: Db,
  next: ReminderSettings,
  text: { title: string; body: string; channel: string },
): Promise<ApplyResult> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  if (next.enabled) {
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (current.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
    if (!granted) {
      await setSetting(db as SQLiteDatabase, KEY_ON, 'false');
      return 'denied';
    }
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: text.channel,
        importance: AndroidImportance.DEFAULT,
      });
    }
    const [hour, minute] = next.time.split(':').map(Number);
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: { title: text.title, body: text.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hour ?? 19, minute: minute ?? 0, channelId: CHANNEL_ID },
    });
  }
  await setSetting(db as SQLiteDatabase, KEY_ON, next.enabled ? 'true' : 'false');
  await setSetting(db as SQLiteDatabase, KEY_TIME, next.time);
  return next.enabled ? 'on' : 'off';
}
