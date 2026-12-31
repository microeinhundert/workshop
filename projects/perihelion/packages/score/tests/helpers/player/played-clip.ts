import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Number, Option, Predicate, Record, Schema, Struct } from 'effect';

import type { Music } from '#src/shared/model/music.ts';
import { colourAt } from '#tests/helpers/player/played-acts.ts';
import { placeOf, type Reading, type Setting, settingOf } from '#tests/helpers/player/played-channel.ts';
import { PlayedChannel, type PlayedClip, type PlayedColour, type PlayedEntry, type PlayedScore } from '#tests/helpers/player/played-documents.ts';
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
 * A head: its index in its group, and how many the group has.
 */
export interface Head {
  readonly count: number;
  readonly index: number;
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
 * What a Clip has set the channels of a head to so far.
 */
type Settings = {
  readonly [Channel in string]: Setting;
};

/**
 * A head that no entry of a Clip has set yet.
 */
const UNSET: Settings = {};

/**
 * A channel that no entry of a Clip has set yet.
 */
const UNSET_CHANNEL: Setting = {
  base: Option.none(),
  swing: 0,
};

/**
 * `colour`: the flag that takes a channel of a colour out of the light, by the brightest channel of the colour.
 */
const flagOf = (channel: number, brightest: number): Setting => {
  const share = Option.getOrElse(Number.divide(channel, brightest), Function.constant(1));

  return {
    base: Option.some(Number.min((1 - share) / 0.98, 1)),
    swing: 0,
  };
};

/**
 * `colour`: the flags that make a colour.
 */
const flagsOf = ({ blue, green, red }: PlayedColour): Settings => {
  const brightest = Array.max([red, green, blue], Number.Order);

  return {
    Cyan: flagOf(red, brightest),
    Magenta: flagOf(green, brightest),
    Yellow: flagOf(blue, brightest),
  };
};

/**
 * `mirrored`: a setting as a mirrored head takes it.
 */
const mirrored = (channel: string, { base, swing }: Setting, { Selection = {} }: PlayedEntry): Setting => {
  if (channel === 'Pan' && Selection.bIsPanMirrored === true) {
    return {
      base: Option.map(base, Number.multiply(-1)),
      swing: -swing,
    };
  }

  if (channel === 'Tilt' && Selection.bIsTiltMirrored === true) {
    return {
      base,
      swing: -swing,
    };
  }

  return {
    base,
    swing,
  };
};

/**
 * Reads what an entry sets the channels of numbers to.
 */
const readChannels = Schema.decodeUnknownOption(Schema.Record(Schema.String, PlayedChannel));

/**
 * The channels of a head with the flags of the colour that an entry names, if it names one.
 */
const colouredBy = (before: Settings, { Parameters }: PlayedEntry, colourOf: (name: string) => PlayedColour): Settings => {
  if (Predicate.isUndefined(Parameters.Color)) {
    return before;
  }

  const { Preset } = Array.headNonEmpty(Parameters.Color.Values);

  return Struct.assign(before, flagsOf(colourOf(Preset)));
};

/**
 * What an entry sets the channels of a head to, over what those before it set.
 */
const settingsOf = (coloured: Settings, entry: PlayedEntry, reading: Reading): Settings => {
  const channels = Option.getOrThrow(readChannels(Struct.omit(entry.Parameters, ['Color'])));

  const set = Record.map(channels, (channel, name) => {
    const setting = settingOf(channel, coloured[name] ?? UNSET_CHANNEL, reading);

    if (!reading.place.isMirrored) {
      return setting;
    }

    return mirrored(name, setting, entry);
  });

  return Struct.assign(coloured, set);
};

/**
 * What a Clip is asked for: a head at a beat, and what is below it there.
 */
interface Asked {
  readonly beat: number;
  readonly below: HeadValues;
  readonly head: Head;
}

/**
 * What the entries of a Clip set the channels of a head to, one after the other (`entries`).
 */
const clipSettingsAt = ({ music, score }: Played, clip: PlayedClip, { beat, head }: Asked) => {
  const clock = beat - clip.StartBeat + (clip.OffsetBeats ?? 0);
  const stepped = stepsAt(music, clip, beat);

  return Array.reduce(clip.Entries, UNSET, (before, entry) => {
    return Option.match(placeOf(head.index, head.count, entry.Selection ?? {}), {
      onNone: Function.constant(before),
      onSome: (place) => {
        const coloured = colouredBy(before, entry, (name) => {
          return colourAt(score, name, beat);
        });

        return settingsOf(coloured, entry, {
          clock,
          place,
          stepped,
        });
      },
    });
  });
};

/**
 * What a Clip gives a head at a beat, channel by channel, over what is below it (`entries`, `swing`, `reaction`).
 */
export const clipValuesAt = (played: Played, clip: PlayedClip, asked: Asked): HeadValues => {
  const values: HeadValues = Record.map(clipSettingsAt(played, clip, asked), ({ base, swing }, name) => {
    const value = Option.getOrElse(base, Function.constant(asked.below[name] ?? 0)) + swing;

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
    Dimmer: values.Dimmer * gainAt(played.music, clip, asked.beat),
  };
};
