import { Check, CircleCheck, CircleX } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';

import { audioSourceFor } from '../../audio/useListen';
import type { Entry } from '../../content/entries';
import { type Exercise, orderMatches, typedMatches } from '../../learning/exercises';
import { lessonKanuri } from '../../learning/labels';
import { AppText, Button } from '../components';
import { ListenButton } from '../ListenButton';
import { colors, usePalette } from '../theme';

type Feedback = { correct: boolean } | null;

/**
 * Plays a list of exercises one at a time: answer → Check → feedback → Continue.
 * Reports each answer as it is checked, so progress is kept even if the learner leaves.
 */
export function QuizRunner({
  exercises,
  kids,
  onAnswer,
  onFinish,
}: {
  exercises: Exercise[];
  kids: boolean;
  onAnswer: (entry: Entry, correct: boolean) => void | Promise<void>;
  onFinish: (score: number, total: number) => void;
}) {
  const { t } = useTranslation();
  const p = usePalette();
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [order, setOrder] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const ex = exercises.at(index);
  if (!ex) return null;

  const ready =
    ex.type === 'type' ? typed.trim().length > 0 : ex.type === 'order' ? order.length === ex.tiles.length : picked !== null;

  const check = async () => {
    const correct =
      ex.type === 'type'
        ? typedMatches(typed, ex.entry)
        : ex.type === 'order'
          ? orderMatches(
              order.map((i) => ex.tiles.at(i)!),
              ex.entry,
            )
          : picked === ex.entry.id;
    setFeedback({ correct });
    if (correct) setScore((s) => s + 1);
    await onAnswer(ex.entry, correct);
  };

  const next = () => {
    const finalScore = score;
    if (index + 1 >= exercises.length) {
      onFinish(finalScore, exercises.length);
      return;
    }
    setIndex(index + 1);
    setPicked(null);
    setTyped('');
    setOrder([]);
    setFeedback(null);
  };

  const label = (e: Entry) => lessonKanuri(e, t);
  const answerText = ex.type === 'meaning' || ex.type === 'listen' ? ex.entry.english : label(ex.entry).text;

  const optionView = (o: Entry, asKanuri: boolean) => {
    const selected = picked === o.id;
    const reveal = feedback !== null;
    const isAnswer = o.id === ex.entry.id;
    const text = asKanuri ? label(o).text : o.english;
    const tone = reveal && isAnswer ? 'border-green-600 bg-green-600' : reveal && selected ? 'border-clay-600 bg-clay-600' : selected ? 'border-gold-500 bg-indigo-600' : 'border-sand-200 bg-white dark:border-indigo-700 dark:bg-indigo-800';
    const light = (reveal && (isAnswer || selected)) || selected;
    return (
      <Pressable
        key={o.id}
        testID={`option-${o.id}`}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: reveal }}
        accessibilityLabel={text}
        disabled={reveal}
        onPress={() => setPicked(o.id)}
        className={`min-h-[60px] justify-center rounded-2xl border-2 px-4 py-3 ${tone} ${kids ? 'min-h-[76px]' : ''}`}
      >
        <Text
          maxFontSizeMultiplier={1.6}
          className={`${asKanuri ? 'font-bold' : 'font-semibold'} ${kids ? 'text-2xl' : 'text-lg'} ${light ? 'text-white' : 'text-ink dark:text-sand-50'} ${asKanuri && label(o).sample ? 'italic' : ''}`}
        >
          {text}
        </Text>
      </Pressable>
    );
  };

  const prompt = () => {
    const k = label(ex.entry);
    switch (ex.type) {
      case 'meaning':
        return (
          <>
            <AppText variant="muted">{t('quiz.whatMeans')}</AppText>
            <View className="flex-row items-center gap-3">
              <Text maxFontSizeMultiplier={1.5} className={`flex-1 font-bold text-3xl text-indigo-700 dark:text-gold-400 ${k.sample ? 'italic' : ''}`}>
                {k.text}
              </Text>
              <ListenButton size="small" source={audioSourceFor(ex.entry.audio)} word={k.text} />
            </View>
          </>
        );
      case 'listen':
        return (
          <>
            <AppText variant="muted">{t('quiz.listenChoose')}</AppText>
            <ListenButton source={audioSourceFor(ex.entry.audio)} word={t('quiz.theWord')} />
          </>
        );
      case 'kanuri':
        return (
          <>
            <AppText variant="muted">{t('quiz.howSay')}</AppText>
            <AppText variant="title">{ex.entry.english}</AppText>
          </>
        );
      case 'type':
        return (
          <>
            <AppText variant="muted">{t('quiz.typeIt')}</AppText>
            <AppText variant="title">{ex.entry.english}</AppText>
          </>
        );
      case 'order':
        return (
          <>
            <AppText variant="muted">{t('quiz.putInOrder')}</AppText>
            <AppText variant="title">{ex.entry.english}</AppText>
          </>
        );
      case 'blank':
        return (
          <>
            <AppText variant="muted">{t('quiz.fillGap')}</AppText>
            <AppText variant="heading">{`${ex.before}_____${ex.after}`}</AppText>
            {ex.entry.example_english ? <AppText variant="muted">{ex.entry.example_english}</AppText> : null}
          </>
        );
    }
  };

  const answerArea = () => {
    switch (ex.type) {
      case 'meaning':
      case 'listen':
        return ex.options.map((o) => optionView(o, false));
      case 'kanuri':
      case 'blank':
        return ex.options.map((o) => optionView(o, true));
      case 'type':
        return (
          <View className="gap-2">
            <TextInput
              testID="type-input"
              accessibilityLabel={t('quiz.typeIt')}
              placeholder={t('quiz.typeHere')}
              placeholderTextColor={p.placeholder}
              value={typed}
              editable={feedback === null}
              onChangeText={(v) => setTyped(v.slice(0, 80))}
              autoCorrect={false}
              autoCapitalize="none"
              autoComplete="off"
              importantForAutofill="no"
              className="min-h-[60px] rounded-2xl border-2 border-sand-200 bg-white px-4 font-bold text-2xl text-ink dark:border-indigo-700 dark:bg-indigo-800 dark:text-sand-50"
            />
            <AppText variant="small">{t('quiz.specialLettersOptional')}</AppText>
          </View>
        );
      case 'order':
        return (
          <View className="gap-3">
            <View className="min-h-[64px] flex-row flex-wrap gap-2 rounded-2xl border-2 border-dashed border-sand-200 p-2 dark:border-indigo-700">
              {order.map((i, pos) => (
                <Pressable
                  key={`${i}-${pos}`}
                  accessibilityRole="button"
                  accessibilityLabel={t('quiz.removeWord', { word: ex.tiles.at(i) })}
                  disabled={feedback !== null}
                  onPress={() => setOrder(order.filter((_, k) => k !== pos))}
                  className="min-h-[48px] justify-center rounded-xl bg-indigo-600 px-4"
                >
                  <Text maxFontSizeMultiplier={1.5} className="font-bold text-lg text-white">
                    {ex.tiles.at(i)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View className="flex-row flex-wrap gap-2">
              {ex.tiles.map((w, i) =>
                order.includes(i) ? null : (
                  <Pressable
                    key={`${w}-${i}`}
                    testID={`tile-${i}`}
                    accessibilityRole="button"
                    accessibilityLabel={w}
                    disabled={feedback !== null}
                    onPress={() => setOrder([...order, i])}
                    className="min-h-[48px] justify-center rounded-xl border-2 border-sand-200 bg-white px-4 dark:border-indigo-700 dark:bg-indigo-800"
                  >
                    <Text maxFontSizeMultiplier={1.5} className="font-bold text-lg text-ink dark:text-sand-50">
                      {w}
                    </Text>
                  </Pressable>
                ),
              )}
            </View>
          </View>
        );
    }
  };

  return (
    <View className="gap-4">
      <View
        className="h-3 overflow-hidden rounded-full bg-sand-200 dark:bg-indigo-800"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('quiz.progress', { n: index + 1, total: exercises.length })}
        accessibilityValue={{ min: 0, max: exercises.length, now: index }}
      >
        <View className="h-3 rounded-full bg-gold-500" style={{ width: `${(index / exercises.length) * 100}%` }} />
      </View>
      <AppText variant="small">{t('quiz.progress', { n: index + 1, total: exercises.length })}</AppText>

      <View className="gap-2" testID={`question-${ex.entry.id}`}>
        {prompt()}
      </View>
      <View className="gap-3" accessibilityRole="radiogroup">
        {answerArea()}
      </View>

      {feedback ? (
        <View
          accessibilityLiveRegion="assertive"
          className={`gap-1 rounded-2xl p-4 ${feedback.correct ? 'bg-green-600' : 'bg-clay-600'}`}
        >
          <View className="flex-row items-center gap-2">
            {feedback.correct ? <CircleCheck size={24} color={colors.white} /> : <CircleX size={24} color={colors.white} />}
            <Text maxFontSizeMultiplier={1.5} className="font-bold text-xl text-white">
              {feedback.correct ? t('quiz.correct') : t('quiz.notQuite')}
            </Text>
          </View>
          {feedback.correct ? null : (
            <Text maxFontSizeMultiplier={1.5} className="font-semibold text-base text-white">
              {t('quiz.answerWas', { answer: answerText })}
            </Text>
          )}
        </View>
      ) : null}

      {feedback ? (
        <Button testID="continue" large icon={Check} label={t('common.continue')} onPress={next} />
      ) : (
        <Button testID="check" large icon={Check} label={t('quiz.check')} onPress={() => void check()} disabled={!ready} />
      )}
    </View>
  );
}
