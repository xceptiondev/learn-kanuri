/**
 * Phase 7 (app side): daily practice reminder and links to the public
 * privacy, terms and account-deletion pages.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { createTestDb } from '../test-utils/nodeSqlite';

const mockDb = createTestDb();
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const mockNotifications = {
  granted: true,
  canAskAgain: true,
  scheduled: [] as { identifier: string; trigger: { hour: number; minute: number; type: string } }[],
};
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: mockNotifications.canAskAgain })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: mockNotifications.granted })),
  setNotificationChannelAsync: jest.fn(async () => null),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    mockNotifications.scheduled = mockNotifications.scheduled.filter((n) => n.identifier !== id);
  }),
  scheduleNotificationAsync: jest.fn(async (req: { identifier: string; trigger: { hour: number; minute: number; type: string } }) => {
    mockNotifications.scheduled.push(req);
    return req.identifier;
  }),
}));

import { parseConfig } from '../config';
import { migrate } from '../db/schema';
import { initI18n } from '../i18n';
import { legalUrl, openLegal } from '../legal/links';
import { ReminderSettings } from '../reminders/ReminderSettings';
import { readReminder } from '../reminders/reminders';

beforeAll(async () => {
  initI18n('en');
  await migrate(mockDb as never);
});
beforeEach(async () => {
  mockNotifications.scheduled = [];
  mockNotifications.granted = true;
  mockNotifications.canAskAgain = true;
  await mockDb.runAsync("DELETE FROM app_settings WHERE key LIKE 'reminder.%'");
});

describe('daily reminder', () => {
  it('is off by default and asks for permission only when turned on', async () => {
    const notif = jest.requireMock('expo-notifications');
    notif.requestPermissionsAsync.mockClear();
    await render(<ReminderSettings />);
    const toggle = await screen.findByTestId('reminder-toggle');
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(notif.requestPermissionsAsync).not.toHaveBeenCalled();

    await fireEvent.press(toggle);
    expect(await screen.findByText('Reminder set for 19:00 every day.')).toBeTruthy();
    expect(notif.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockNotifications.scheduled).toEqual([
      expect.objectContaining({ identifier: 'daily-practice', trigger: expect.objectContaining({ type: 'daily', hour: 19, minute: 0 }) }),
    ]);
    expect(await readReminder(mockDb as never)).toEqual({ enabled: true, time: '19:00' });
  });

  it('moves the reminder to the chosen time, keeping only one', async () => {
    await render(<ReminderSettings />);
    await fireEvent.press(await screen.findByTestId('reminder-toggle'));
    await fireEvent.press(await screen.findByTestId('reminder-time-07:00'));
    expect(await screen.findByText('Reminder set for 07:00 every day.')).toBeTruthy();
    expect(mockNotifications.scheduled).toHaveLength(1);
    expect(mockNotifications.scheduled[0]?.trigger).toMatchObject({ hour: 7, minute: 0 });
  });

  it('turns off cleanly', async () => {
    await render(<ReminderSettings />);
    await fireEvent.press(await screen.findByTestId('reminder-toggle'));
    await fireEvent.press(await screen.findByTestId('reminder-toggle'));
    expect(await screen.findByText('Reminder turned off.')).toBeTruthy();
    expect(mockNotifications.scheduled).toEqual([]);
    expect((await readReminder(mockDb as never)).enabled).toBe(false);
  });

  it('stays off if the phone refuses notifications', async () => {
    mockNotifications.granted = false;
    await render(<ReminderSettings />);
    await fireEvent.press(await screen.findByTestId('reminder-toggle'));
    expect(await screen.findByText(/Notifications are turned off for this app/)).toBeTruthy();
    expect(mockNotifications.scheduled).toEqual([]);
    expect(screen.getByTestId('reminder-toggle').props.accessibilityState.checked).toBe(false);
  });
});

describe('policy pages', () => {
  it('point at the public website by default, or a configured address', () => {
    expect(legalUrl('privacy')).toBe('https://xceptiondev.github.io/learn-kanuri/privacy.html');
    expect(parseConfig({ EXPO_PUBLIC_LEGAL_URL: 'https://learnkanuri.ng/' }).legalUrl).toBe('https://learnkanuri.ng');
    expect(() => parseConfig({ EXPO_PUBLIC_LEGAL_URL: 'http://insecure.example' })).toThrow();
  });

  it('open in the browser from the links', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openLegal('delete-account');
    expect(open).toHaveBeenCalledWith('https://xceptiondev.github.io/learn-kanuri/delete-account.html');
  });
});
