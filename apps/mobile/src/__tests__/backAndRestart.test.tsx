/**
 * Phone-test findings (Redmi 12, 23 Dec 2026):
 *  1. Back closed the app from every screen. Cause: predictive back was on, and on
 *     Android 13–15 React Native 0.88 then never receives Back (it only registers its
 *     handler on Android 16+). It must stay off until React Native handles it there.
 *  2. After Back on Home, reopening resumed silently; it should play the welcome screen.
 */
import { render } from '@testing-library/react-native';
import { act } from 'react';
import { AppState, type AppStateStatus, BackHandler, Text } from 'react-native';

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (fn: () => () => void) => useEffect(fn, [fn]) };
});

import appJson from '../../app.json';
import { useExitOnBack, useFreshStartAfterClose } from '../navigation/useExitOnBack';

test('predictive back stays off (Back must reach the app on Android 13–15)', () => {
  expect(appJson.expo.android.predictiveBackGestureEnabled).toBe(false);
});

describe('welcome screen after closing from Home', () => {
  type Listener = Parameters<typeof BackHandler.addEventListener>[1];
  let backListeners: Listener[];
  let appStateListeners: ((s: AppStateStatus) => void)[];

  beforeEach(() => {
    backListeners = [];
    appStateListeners = [];
    jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, fn) => {
      backListeners.push(fn);
      return { remove: () => backListeners.splice(backListeners.indexOf(fn), 1) };
    });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, fn) => {
      appStateListeners.push(fn as (s: AppStateStatus) => void);
      return { remove: () => appStateListeners.splice(appStateListeners.indexOf(fn as never), 1) };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  function Home() {
    useExitOnBack();
    return <Text>home</Text>;
  }
  const back = () => backListeners.at(-1)?.({} as Parameters<Listener>[0]);
  const setState = (s: AppStateStatus) => appStateListeners.forEach((fn) => fn(s));

  test('Back on Home closes the app, and the next open plays the welcome screen once', async () => {
    const fresh = jest.fn();
    function Shell() {
      useFreshStartAfterClose(fresh);
      return <Home />;
    }
    await render(<Shell />);

    await act(async () => {
      expect(back()).toBe(true);
    });
    expect(BackHandler.exitApp).toHaveBeenCalledTimes(1);

    await act(async () => setState('background'));
    await act(async () => setState('active'));
    expect(fresh).toHaveBeenCalledTimes(1);

    // Switching apps without closing from Home resumes normally.
    await act(async () => setState('background'));
    await act(async () => setState('active'));
    expect(fresh).toHaveBeenCalledTimes(1);
  });
});
