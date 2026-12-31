import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { anyScoreWith } from '#tests/helpers/any-score.ts';
import { STRICT } from '#tests/helpers/refusals.ts';

/**
 * The file of a Score.
 */
const ScoreFile = Schema.fromJsonString(Score);

/**
 * Whether two Scores are the same.
 */
const isSameScore = Schema.toEquivalence(Schema.toType(Score));

/**
 * Whether a Score is read back from its file as it was written.
 */
const assertReadBack = Effect.fnUntraced(function* (score: Score) {
  const text = yield* Schema.encodeEffect(ScoreFile)(score);
  const read = yield* Schema.decodeEffect(ScoreFile, STRICT)(text);

  assert.isTrue(isSameScore(read, score));
});

describe('A Score is read back from its file as it was written', () => {
  it.effect.prop('with a Lane of heads', [anyScoreWith('fixtures')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the Rail trusses', [anyScoreWith('rails')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the Flown trusses', [anyScoreWith('flown')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop(
    'with a Lane of lasers',
    [anyScoreWith('lasers')],
    ([score]) => {
      return assertReadBack(score);
    },
    {
      arbitrary: {
        // An entry names a bank, a gap column or a projector, and most random ones name several.
        maxDiscards: 10_000,
      },
    },
  );

  it.effect.prop('with a Lane of the Strobes', [anyScoreWith('strobes')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the Pixel lines', [anyScoreWith('pixel-lines')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the Screens', [anyScoreWith('screens')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop(
    'with a Lane of Looks',
    [anyScoreWith('looks')],
    ([score]) => {
      return assertReadBack(score);
    },
    {
      arbitrary: {
        // A Look has an entry of several kinds, and each may contradict itself.
        maxDiscards: 10_000,
      },
    },
  );

  it.effect.prop('with a Lane of the flames', [anyScoreWith('flames')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the jets', [anyScoreWith('jets')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the confetti', [anyScoreWith('confetti')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane for each kind of smoke', [anyScoreWith('smoke-bed')], ([score]) => {
    return assertReadBack(score);
  });

  it.effect.prop('with a Lane of the smoke and one of the sparks', [anyScoreWith('sparks')], ([score]) => {
    return assertReadBack(score);
  });
});
