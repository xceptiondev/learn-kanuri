import { router } from 'expo-router';

import { AppText, Card, PageHero, Screen } from '../ui/components';
import { ListenButton } from '../ui/ListenButton';

// A plain test tone (not speech): checks the phone can play the app's audio format.
const SOUND_CHECK = require('../../assets/audio/sound-check.m4a');

/**
 * Font, text-direction and sound check for real devices.
 * These are character samples for rendering only, NOT Kanuri words.
 */
export default function ScriptTest() {
  return (
    <Screen hero={<PageHero title="Script display test" subtitle="Character samples, not Kanuri words" onBack={() => router.back()} />}>
      <Card>
        <AppText variant="heading">Latin letters and tone marks</AppText>
        <AppText variant="kanuri">ǝ Ǝ ŋ Ŋ ɍ Ɍ</AppText>
        <AppText variant="kanuri">á à â ǎ · é è ê ǝ́ ǝ̀</AppText>
      </Card>
      <Card>
        <AppText variant="heading">Arabic script (Ajami), right to left</AppText>
        <AppText variant="ajami">ا ب ت ث ج ح خ د ذ ر ز س ش</AppText>
        <AppText variant="ajami">ٻ ڟ ڠ ݐ · بَ بُ بِ بْ</AppText>
      </Card>
      <Card>
        <AppText variant="heading">Sound check</AppText>
        <AppText variant="muted">Plays a short beep the same way the app will play recordings.</AppText>
        <ListenButton source={SOUND_CHECK} word="test tone" />
      </Card>
      <Card>
        <AppText variant="heading">Mixed direction</AppText>
        <AppText variant="body">{'Sample: ا ب ت (Ajami letters) and ǝ (Latin)'}</AppText>
      </Card>
    </Screen>
  );
}
