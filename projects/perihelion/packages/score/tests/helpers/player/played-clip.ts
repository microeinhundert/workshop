import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Number, Option, Predicate, Record } from 'effect';

import type { Music } from '#src/shared/model/music.ts';
import { colourOf, paletteAt, paletteBefore } from '#tests/helpers/player/played-acts.ts';
import type { PlayedClip, PlayedScore } from '#tests/helpers/player/played-documents.ts';
import { type Head, settingsOf } from '#tests/helpers/player/played-entries.ts';
import { gainAt, stepsAt } from '#tests/helpers/player/played-music.ts';

/**
 * The channels of a head by their names in the file.
 */
export type HeadValues = {
  readonly [Channel in string]: number;
};

/**
 * What the player plays.
 */
export interface Played {
  readonly music: Music;
  readonly score: PlayedScore;
}

/**
 * A Clip and the beat it ends on.
 */
export interface Ending {
  readonly clip: PlayedClip;
  readonly end: number;
}

/**
 * The ranges that a swing is held within, of the channels the moments swing.
 */
const RANGES = LookupTable.make({
  Pan: {
    maximum: 270,
    minimum: -270,
  },
  Tilt: {
    maximum: 180,
    minimum: 0,
  },
});

/**
 * What a Clip is asked for: a head at a beat, and what is below it there.
 */
interface Asked {
  readonly beat: number;
  readonly below: HeadValues;
  readonly head: Head;
}

/**
 * What the entries of a Clip set the channels of a head to at a beat. One that
 * plays on past its end keeps the palette from just before that (`names`).
 */
const clipSettingsAt = ({ music, score }: Played, { clip, end }: Ending, { beat, head }: Omit<Asked, 'below'>) => {
  const palette = beat < end ? paletteAt(score, beat) : paletteBefore(score, end);

  return settingsOf(score, clip, {
    clock: beat - clip.StartBeat + (clip.OffsetBeats ?? 0),
    colourOf: (name) => {
      return colourOf(score, name, palette);
    },
    head,
    stepped: stepsAt(music, clip, beat),
  });
};

/**
 * What a Clip gives a head at a beat, channel by channel, over what is below it (`entries`, `swing`, `reaction`).
 */
export const clipValuesAt = (played: Played, ending: Ending, asked: Asked): HeadValues => {
  const { beat, below } = asked;

  const values: HeadValues = Record.map(clipSettingsAt(played, ending, asked), ({ base, swing }, name) => {
    const value = Option.getOrElse(base, Function.constant(below[name] ?? 0)) + swing;

    return Option.match(RANGES.lookup(name), {
      onNone: Function.constant(value),
      onSome: (range) => {
        return Number.clamp(value, range);
      },
    });
  });

  if (Predicate.isUndefined(values.Dimmer)) {
    return values;
  }

  return {
    ...values,
    Dimmer: values.Dimmer * gainAt(played.music, ending.clip, beat),
  };
};

/**
 * `light`: whether a Clip lights a head. It sets its `Dimmer` then, and not only to values that are 0 for this head.
 */
export const lights = (played: Played, ending: Ending, head: Head) => {
  const { Dimmer } = clipSettingsAt(played, ending, {
    beat: ending.clip.StartBeat,
    head,
  });

  if (Predicate.isUndefined(Dimmer)) {
    return false;
  }

  return !Dimmer.isStill || !Option.contains(Dimmer.base, 0);
};
