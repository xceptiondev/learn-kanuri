/** Global Jest mocks for native modules that have no JavaScript fallback. */
jest.mock('expo-audio', () => {
  const listeners: ((s: { didJustFinish: boolean }) => void)[] = [];
  const player = {
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => {}),
    replace: jest.fn(),
    remove: jest.fn(),
    addListener: jest.fn((_event: string, fn: (s: { didJustFinish: boolean }) => void) => {
      listeners.push(fn);
      return { remove: () => listeners.splice(listeners.indexOf(fn), 1) };
    }),
    /** Test helper: pretend the current sound reached its end. */
    __finish: () => [...listeners].forEach((fn) => fn({ didJustFinish: true })),
  };
  return {
    __player: player,
    useAudioPlayer: jest.fn(() => player),
    useAudioPlayerStatus: jest.fn(() => ({ playing: false, didJustFinish: false, isLoaded: true, duration: 1, currentTime: 0 })),
    setAudioModeAsync: jest.fn(async () => {}),
  };
});

// Secure store: an in-memory stand-in for the Android Keystore-backed store.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 0,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});
