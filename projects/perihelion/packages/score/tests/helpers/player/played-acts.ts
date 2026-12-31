import { Array, Function, Match, Option, Predicate, String, Tuple } from 'effect';

import type { PlayedAct, PlayedColour, PlayedScore } from '#tests/helpers/player/played-documents.ts';

/**
 * An Act and the beat it starts on.
 */
interface PlacedAct {
  readonly act: PlayedAct;
  readonly start: number;
}

/**
 * `act-order` and `show-end`: the Act that plays at a beat, the last one after the Acts have ended.
 */
const actAt = ({ Acts }: PlayedScore, beat: number): PlacedAct => {
  const [, placed] = Array.mapAccum(Acts, 0, (start, act) => {
    return Tuple.make(start + act.Beats, {
      act,
      start,
    });
  });

  return Option.getOrThrow(
    Array.findLast(placed, ({ start }) => {
      return start <= beat;
    }),
  );
};

/**
 * `phrases` and `drops`: which Act plays at a beat, and the energy it gives the crowd.
 */
export const crowdAt = (score: PlayedScore, beat: number) => {
  const { act, start } = actAt(score, beat);
  const isDropped = Predicate.isNotUndefined(act.Drop) && (beat - start) % act.PhraseBeats >= act.Drop.Beat;

  return {
    act: act.Id,
    energy: act.Energy + (isDropped ? (act.Drop?.Lift ?? 0) : 0),
  };
};

/**
 * The palette of the Act that plays at a beat.
 */
export const paletteAt = (score: PlayedScore, beat: number) => {
  return actAt(score, beat).act.Palette;
};

/**
 * The palette of the Act that plays just before a beat after the first. An Act has whole beats, and a
 * Clip a sixteenth of one at least, so the middle of the last thirty-second lies in no other Act.
 */
export const paletteBefore = (score: PlayedScore, end: number) => {
  return paletteAt(score, Math.ceil(end) - 1);
};

/**
 * `names`: the colour of a name under a palette.
 */
export const colourOf = (score: PlayedScore, name: string, Palette: PlayedAct['Palette']): PlayedColour => {
  return Match.value(String.toLowerCase(name)).pipe(
    Match.when('key', Function.constant(Palette.Primary)),
    Match.when('accent', Function.constant(Palette.Secondary)),
    // Any other name is a preset's.
    Match.orElse((wanted) => {
      const preset = Array.findFirst(score.ColourPresets, ({ Name }) => {
        return String.toLowerCase(Name) === wanted;
      });

      return Option.getOrThrow(preset).Color;
    }),
  );
};
