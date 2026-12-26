import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

import { audioSourceFor } from './useListen';

export interface ReadAlongLine {
  /** What is timed when there is no recording: the text being read. */
  text: string;
  audio: string | null;
}

/** Reading time for a line with no recording: about 0.45 s a word, 2.5–9 s. */
export function lineDurationMs(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.min(9000, Math.max(2500, words * 450));
}

/**
 * Read-along: plays a story line by line, highlighting each line while it is
 * heard (its recording) or read (timed by length, when there is no recording
 * yet). Tapping a line plays just that line.
 */
export function useReadAlong(lines: readonly ReadAlongLine[], onReachLine: (index: number) => void) {
  const player = useAudioPlayer(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [playingAll, setPlayingAll] = useState(false);
  const state = useRef({ current, playingAll, lines, onReachLine });
  useEffect(() => {
    state.current = { current, playingAll, lines, onReachLine };
  });

  const advance = useCallback(() => {
    const { current: at, playingAll: all, lines: ls } = state.current;
    if (!all || at === null) return;
    if (at + 1 < ls.length) setCurrent(at + 1);
    else setPlayingAll(false);
  }, []);

  // A recording ending moves the read-along on.
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) advance();
    });
    return () => sub.remove();
  }, [player, advance]);

  // Each new line: play its recording, or time it.
  useEffect(() => {
    if (current === null) return;
    const line = lines.at(current);
    if (!line) return;
    state.current.onReachLine(current);
    const src = audioSourceFor(line.audio);
    if (src !== null) {
      player.replace(src);
      player.play();
      return;
    }
    if (!playingAll) return;
    const id = setTimeout(advance, lineDurationMs(line.text));
    return () => clearTimeout(id);
  }, [current, playingAll, lines, player, advance]);

  const playAll = useCallback((from = 0) => {
    setCurrent(null); // re-trigger even when starting on the same line
    setPlayingAll(true);
    setTimeout(() => setCurrent(from), 0);
  }, []);

  const stop = useCallback(() => {
    setPlayingAll(false);
    player.pause();
  }, [player]);

  const playLine = useCallback(
    (index: number) => {
      setPlayingAll(false);
      player.pause();
      setCurrent(null);
      setTimeout(() => setCurrent(index), 0);
    },
    [player],
  );

  return { current, playingAll, playAll, stop, playLine };
}
