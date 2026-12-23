import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

/**
 * For a learner's Home screen only: while Home is showing, the Android Back
 * button closes the app. Everywhere else Back retraces the user's own steps
 * (tab history + screen stack), so it always leads back to Home first.
 */
export function useExitOnBack(): void {
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        BackHandler.exitApp();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}
