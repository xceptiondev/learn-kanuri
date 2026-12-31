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
  // Recorder: "records" until stopped; tests set how long it ran.
  interface MockRecorder {
    __durationMs: number;
    uri: string | null;
    prepareToRecordAsync: jest.Mock;
    record: jest.Mock;
    stop: jest.Mock;
    getStatus: jest.Mock;
  }
  const recorder: MockRecorder = {
    __durationMs: 2400,
    uri: null,
    prepareToRecordAsync: jest.fn(async () => {}),
    record: jest.fn(),
    stop: jest.fn(async (): Promise<void> => {
      recorder.uri = 'file:///data/user/0/ng.learnkanuri.app/cache/recording.m4a';
    }),
    getStatus: jest.fn(() => ({ canRecord: true, isRecording: false, durationMillis: recorder.__durationMs })),
  };
  return {
    __player: player,
    __recorder: recorder,
    useAudioPlayer: jest.fn(() => player),
    useAudioPlayerStatus: jest.fn(() => ({ playing: false, didJustFinish: false, isLoaded: true, duration: 1, currentTime: 0 })),
    setAudioModeAsync: jest.fn(async () => {}),
    useAudioRecorder: jest.fn(() => recorder),
    useAudioRecorderState: jest.fn(() => ({ canRecord: true, isRecording: false, durationMillis: 0 })),
    requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
    RecordingPresets: { HIGH_QUALITY: { extension: '.m4a', sampleRate: 44100, numberOfChannels: 2, bitRate: 128000 } },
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


// Keyboard handling: the library's own test stand-in (plain ScrollView).
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));
