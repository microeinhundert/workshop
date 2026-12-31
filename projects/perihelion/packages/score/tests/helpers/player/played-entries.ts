import { Array, Function, Number, Option, Predicate, Record, Schema, String, Struct } from 'effect';

import { placeOf, type Reading, type Setting, settingOf } from '#tests/helpers/player/played-channel.ts';
import { PlayedChannel, type PlayedClip, type PlayedColour, type PlayedCommandEntry, type PlayedEntry, type PlayedScore } from '#tests/helpers/player/played-documents.ts';

/**
 * A head: its group, its index there, and how many the group has.
 */
export interface Head {
  readonly count: number;
  readonly group: string;
  readonly index: number;
}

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
  isStill: false,
  swing: 0,
};

/**
 * A channel that stands at a value.
 */
const still = (value: number): Setting => {
  return {
    base: Option.some(value),
    isStill: true,
    swing: 0,
  };
};

/**
 * Something that a Score brings under a name.
 */
interface Named {
  readonly Name: string;
}

/**
 * Something that a Score brings, by its name.
 */
export const namedBy = <Held extends Named>(held: readonly Held[], wanted: string) => {
  const found = Array.findFirst(held, ({ Name }) => {
    return String.toLowerCase(Name) === String.toLowerCase(wanted);
  });

  return Option.getOrThrow(found);
};

/**
 * `colour`: the flag that takes a channel of a colour out of the light, by the brightest channel of the colour.
 */
const flagOf = (channel: number, brightest: number) => {
  const share = Option.getOrElse(Number.divide(channel, brightest), Function.constant(1));

  return still(Number.min((1 - share) / 0.98, 1));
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
const mirrored = (channel: string, setting: Setting, { Selection = {} }: PlayedCommandEntry): Setting => {
  if (channel === 'Pan' && Selection.bIsPanMirrored === true) {
    return {
      ...setting,
      base: Option.map(setting.base, Number.multiply(-1)),
      swing: -setting.swing,
    };
  }

  if (channel === 'Tilt' && Selection.bIsTiltMirrored === true) {
    return {
      ...setting,
      swing: -setting.swing,
    };
  }

  return setting;
};

/**
 * Reads what an entry sets the channels of numbers to.
 */
const readChannels = Schema.decodeUnknownOption(Schema.Record(Schema.String, PlayedChannel));

/**
 * What the entries of a Clip are read with: its clock, the Onset's step, and the colour of a name.
 */
interface Hearing extends Omit<Reading, 'place'> {
  readonly colourOf: (name: string) => PlayedColour;
}

/**
 * The channels of a head with the flags of the colour that an entry names, if it names one.
 */
const colouredBy = (before: Settings, { Parameters }: PlayedCommandEntry, { colourOf }: Hearing): Settings => {
  if (Predicate.isUndefined(Parameters.Color)) {
    return before;
  }

  const { Preset } = Array.headNonEmpty(Parameters.Color.Values);

  return Struct.assign(before, flagsOf(colourOf(Preset)));
};

/**
 * What an entry sets the channels of a head at a place to, over what those before it set.
 */
const setBy = (before: Settings, entry: PlayedCommandEntry, reading: Hearing & Reading): Settings => {
  const coloured = colouredBy(before, entry, reading);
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
 * Which heads an entry names: those of a group, or one of them. The two kinds of entry write it in two ways.
 */
export const namedHeads = (entry: PlayedEntry) => {
  if (Predicate.hasProperty(entry, 'Position')) {
    return {
      group: entry.Group,
      index: Option.fromUndefinedOr(entry.Index),
    };
  }

  return {
    group: entry.Group.Group,
    index: Option.fromUndefinedOr(entry.Index?.Index),
  };
};

/**
 * `places`: the place of a head among those an entry names, or nothing where it does not name or pick the head.
 */
const placeAmong = (entry: PlayedEntry, head: Head) => {
  const { group, index } = namedHeads(entry);

  if (group !== head.group) {
    return Option.none();
  }

  return Option.match(index, {
    onNone: () => {
      return placeOf(head.index, head.count, entry.Selection ?? {});
    },
    onSome: (single) => {
      if (single !== head.index) {
        return Option.none();
      }

      return placeOf(0, 1, entry.Selection ?? {});
    },
  });
};

/**
 * How a stored position is read: nothing in it moves, and it has no colour.
 */
const STILL: Hearing = {
  clock: 0,
  colourOf: Function.constant({
    blue: 0,
    green: 0,
    red: 0,
  }),
  stepped: Option.none(),
};

/**
 * `position`: where a stored position sends a head, as the values of an entry for this head alone.
 */
export const sentTo = ({ Positions }: PlayedScore, name: string, head: Head): Settings => {
  const { Entries } = namedBy(Positions, name);

  const settings = Array.reduce(Entries, UNSET, (before, entry) => {
    return Option.match(placeAmong(entry, head), {
      onNone: Function.constant(before),
      onSome: (place) => {
        return setBy(before, entry, {
          ...STILL,
          place,
        });
      },
    });
  });

  return Record.map(settings, ({ base }) => {
    return still(Option.getOrThrow(base));
  });
};

/**
 * `look`: the entries of a Clip, its own or those of the Look it plays.
 */
export const entriesOf = ({ Looks }: PlayedScore, clip: PlayedClip) => {
  if (Predicate.hasProperty(clip, 'Look')) {
    return namedBy(Looks, clip.Look).Fixtures;
  }

  return clip.Entries;
};

/**
 * A head, and what the entries of a Clip are read with for it.
 */
interface AskedHead extends Hearing {
  readonly head: Head;
}

/**
 * What the entries of a Clip set the channels of a head to, one after the other (`entries`, `position-in-order`).
 */
export const settingsOf = (score: PlayedScore, clip: PlayedClip, asked: AskedHead) => {
  const { head } = asked;

  return Array.reduce(entriesOf(score, clip), UNSET, (before, entry) => {
    return Option.match(placeAmong(entry, head), {
      onNone: Function.constant(before),
      onSome: (place) => {
        if (Predicate.hasProperty(entry, 'Position')) {
          return Struct.assign(before, sentTo(score, entry.Position, head));
        }

        return setBy(before, entry, {
          ...asked,
          place,
        });
      },
    });
  });
};
