import { AppText, Card, Screen } from '../ui/components';

/**
 * Font and text-direction check for real devices (Phase 1 acceptance item 6).
 * These are character samples for rendering only, NOT Kanuri words.
 */
export default function ScriptTest() {
  return (
    <Screen>
      <AppText variant="title">Script display test</AppText>
      <AppText variant="muted">Character samples to check fonts on this phone. These are not Kanuri words.</AppText>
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
        <AppText variant="heading">Mixed direction</AppText>
        <AppText variant="body">{'Sample: ا ب ت (Ajami letters) and ǝ (Latin)'}</AppText>
      </Card>
    </Screen>
  );
}
