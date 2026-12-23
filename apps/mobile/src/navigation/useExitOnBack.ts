import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState, BackHandler } from 'react-native';

/**
 * Set when the learner closed the app with Back on Home. Android keeps the app
 * in memory after that, so the next open would silently resume; this flag lets
 * the app treat that next open as a fresh start and play the welcome screen.
 */
let closedFromHome = false;

/**
 * For a learner's Home screen only: while Home is showing, the Android Back
 * button closes the app. Everywhere else Back retraces the user's own steps
 * (tab history + screen stack), so it always leads back to Home first.
 */
export function useExitOnBack(): void {
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        closedFromHome = true;
        BackHandler.exitApp();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}

/**
 * Calls `onFreshStart` when the app comes back after being closed from Home,
 * so the welcome screen plays again. Switching apps or pressing the phone's
 * Home button still resumes where the learner was (normal Android behaviour,
 * and it keeps a lesson in progress).
 */
export function useFreshStartAfterClose(onFreshStart: () => void): void {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && closedFromHome) {
        closedFromHome = false;
        onFreshStart();
      }
    });
    return () => sub.remove();
  }, [onFreshStart]);
}
