/** Global Jest mocks for native modules that have no JavaScript fallback. */
jest.mock('expo-audio', () => {
  const player = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), replace: jest.fn(), remove: jest.fn() };
  return {
    __player: player,
    useAudioPlayer: jest.fn(() => player),
    useAudioPlayerStatus: jest.fn(() => ({ playing: false, didJustFinish: false, isLoaded: true, duration: 1, currentTime: 0 })),
    setAudioModeAsync: jest.fn(async () => {}),
  };
});
