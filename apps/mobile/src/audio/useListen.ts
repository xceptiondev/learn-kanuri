import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback } from 'react';

import { AUDIO_ASSETS } from './assets';

/** The bundled recording for a file name from the content pack, if it shipped with the app. */
export function audioSourceFor(file: string | null | undefined): number | null {
  if (!file || !Object.hasOwn(AUDIO_ASSETS, file)) return null;
  return AUDIO_ASSETS[file] ?? null; // eslint-disable-line security/detect-object-injection -- own key checked above
}

/**
 * Play-only audio: no microphone, no background playback, no network.
 * Tapping again while it plays stops it; after it ends, it starts from the top.
 */
export function useListen(source: number | null) {
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  const toggle = useCallback(async () => {
    if (source === null) return;
    if (status.playing) {
      player.pause();
      return;
    }
    await player.seekTo(0);
    player.play();
  }, [player, source, status.playing]);
  return { available: source !== null, playing: status.playing, toggle };
}
