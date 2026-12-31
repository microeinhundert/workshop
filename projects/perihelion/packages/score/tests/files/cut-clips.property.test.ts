import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Record, Schema } from 'effect';

import { trackSecondsAt } from '#src/shared/model/grid.ts';
import { readPlayed } from '#tests/helpers/moments.ts';
import { cutAt, standingClips } from '#tests/helpers/player/cut-score.ts';
import type { HeadValues } from '#tests/helpers/player/played-clip.ts';
import type { PlayedReaction } from '#tests/helpers/player/played-documents.ts';
import { headAt } from '#tests/helpers/player/played-score.ts';

/**
 * How far a value may be from the one before the cut.
 */
const TOLERANCE = 0.000001;

/**
 * How long before a cut an Onset strikes the second half alone, seconds (`strike`).
 */
const LATE_STRIKE = 0.01;

/**
 * How many places a Clip may be cut at. A power of two, so that no beat is rounded.
 */
const PLACES = 64;

/**
 * A place of a cut, counted from the end of the fade in to the start of the fade out.
 */
const Place = Schema.Int.check(
  Schema.isBetween({
    maximum: PLACES - 1,
    minimum: 1,
  }),
);

/**
 * A head among the first of its group.
 */
const HeadIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: 7,
    minimum: 0,
  }),
);

/**
 * Every quarter of a beat of the Show of the moments.
 */
const BEATS = Array.makeBy(48 * 4, (index) => {
  return index / 4;
});

/**
 * Whether a head shows the same in all its channels.
 */
const isSame = (one: HeadValues, other: HeadValues) => {
  return Record.every(other, (value, channel) => {
    return Math.abs((one[channel] ?? Infinity) - value) < TOLERANCE;
  });
};

/**
 * A cut of one Clip, and the head that is looked at. The number of the
 * Clip and that of its group go round among those there are.
 */
const Cut = Schema.Struct({
  clip: Schema.Natural,
  group: Schema.Natural,
  index: HeadIndex,
  place: Place,
});

/**
 * Whether a Clip with a reaction shows a head the same at every beat after it is cut.
 */
const assertSameWhenCut = Effect.fnUntraced(function* (reaction: PlayedReaction['Kind'] | undefined, { clip: number, group: groupNumber, index, place }: typeof Cut.Type) {
  const { music, score } = yield* readPlayed;

  const reacting = Array.filter(standingClips(score), ({ clip }) => {
    return clip.Reaction?.Kind === reaction;
  });

  const standing = yield* Effect.fromOption(Array.get(reacting, number % reacting.length));
  const group = yield* Effect.fromOption(Array.get(standing.groups, groupNumber % standing.groups.length));

  const head = {
    count: 8,
    group,
    index,
  };

  const { FadeInBeats, FadeOutBeats, LengthBeats, StartBeat } = standing.clip;
  const cut = StartBeat + FadeInBeats + ((LengthBeats - FadeInBeats - FadeOutBeats) * place) / PLACES;

  const before = headAt(
    {
      music,
      score,
    },
    head,
  );

  const after = headAt(
    {
      music,
      score: cutAt(score, standing, cut),
    },
    head,
  );

  const cutSeconds = trackSecondsAt(music.grid, cut);

  const changed = Array.filter(BEATS, (beat) => {
    const early = cutSeconds - trackSecondsAt(music.grid, beat);

    if (early > 0 && early <= LATE_STRIKE) {
      return false;
    }

    return !isSame(after(beat), before(beat));
  });

  assert.deepStrictEqual(changed, [], `the beats that changed for ${group} ${index}, cut at ${cut}`);
});

layer(NodeServices.layer)('A Clip that is cut outside its fades shows the same as before', (it) => {
  it.effect.prop('where nothing scales its light', [Cut], ([cut]) => {
    return assertSameWhenCut(undefined, cut);
  });

  it.effect.prop('where Onsets strike it', [Cut], ([cut]) => {
    return assertSameWhenCut('Strike', cut);
  });

  it.effect.prop('where Onsets step it', [Cut], ([cut]) => {
    return assertSameWhenCut('Step', cut);
  });

  it.effect.prop('where it follows the energy', [Cut], ([cut]) => {
    return assertSameWhenCut('Energy', cut);
  });
});
