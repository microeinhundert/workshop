import type { ScreenUse } from '@microeinhundert/perihelion-remote-control';
import { Array, Match, Option, Predicate, type Schema } from 'effect';

import { valuesNamed } from '#src/shared/model/named-values.ts';
import type { Reaction } from '#src/shared/model/reaction.ts';
import { type Refusal, refusedBy } from '#src/shared/model/refusal.ts';
import { BEAT_TOLERANCE } from '#src/shared/model/show-time.ts';

/**
 * A Clip that fades.
 */
interface Fading {
  readonly fadeInBeats: number;
  readonly fadeOutBeats: number;
  readonly lengthBeats: number;
}

/**
 * Whether the fades of a Clip lie within it, or why not.
 */
export const fadeRefusal = ({ fadeInBeats, fadeOutBeats, lengthBeats }: Fading) => {
  const longest = lengthBeats + BEAT_TOLERANCE;

  if (fadeInBeats > longest) {
    return refusedBy('fades-in-clip', {
      issue: `the fade in is longer than the Clip, which lasts ${lengthBeats} beats`,
      path: ['fadeInBeats'],
    });
  }

  return (
    fadeInBeats + fadeOutBeats <= longest ||
    refusedBy('fades-in-clip', {
      issue: `the fades are longer than the Clip together, which lasts ${lengthBeats} beats`,
      path: ['fadeOutBeats'],
    })
  );
};

/**
 * A Clip that may answer the music.
 */
interface Answering {
  readonly entries: Schema.JsonArray;
  readonly reaction?: Reaction;
}

/**
 * The channels that are the light of heads, lasers, Strobes and Pixel lines.
 */
const LIGHT_CHANNELS = ['dimmer', 'intensity', 'level', 'plates'];

/**
 * Whether an entry is a picture of the Screens, whose light is its own.
 */
const isPicture = Predicate.or(Predicate.hasProperty('preset'), Predicate.hasProperty('layers'));

/**
 * Whether an entry has a phaser or a swing for an Onset to step on. A picture
 * of a screen preset may have one, which only the preset itself says.
 */
const hasSteps = (entry: Schema.Json) => {
  const steps = [...valuesNamed(entry, 'phaser'), ...valuesNamed(entry, 'swing')];

  return Predicate.hasProperty(entry, 'preset') || Array.isReadonlyArrayNonEmpty(steps);
};

/**
 * Whether an entry has light for the music to scale.
 */
const hasLight = (entry: Schema.Json) => {
  return (
    isPicture(entry) ||
    Array.some(LIGHT_CHANNELS, (channel) => {
      return Array.isReadonlyArrayNonEmpty(valuesNamed(entry, channel));
    })
  );
};

/**
 * Whether an Onset has something of a Clip to step on, or why not.
 */
const stepRefusal = (entries: Schema.JsonArray) => {
  return (
    Array.some(entries, hasSteps) ||
    refusedBy('step-has-phaser', {
      issue: 'an Onset steps a phaser or a swing on, and the Clip has neither',
      path: ['reaction', 'kind'],
    })
  );
};

/**
 * Whether the music has light of a Clip to scale, or why not.
 */
const lightRefusal = (entries: Schema.JsonArray) => {
  return (
    Array.some(entries, hasLight) ||
    refusedBy('reaction-has-light', {
      issue: 'the music scales the light of the Clip, and no entry sets any',
      path: ['reaction', 'kind'],
    })
  );
};

/**
 * Whether a Clip has what its reaction changes, or why not.
 */
export const reactionRefusal = ({ entries, reaction }: Answering) => {
  if (Predicate.isUndefined(reaction)) {
    return true;
  }

  return Match.value(reaction.kind).pipe(
    Match.when('step', () => {
      return stepRefusal(entries);
    }),
    Match.whenOr('energy', 'strike', () => {
      return lightRefusal(entries);
    }),
    Match.exhaustive,
  );
};

/**
 * The entries of a Clip of the Screens that say what the Clip says for all of them: how
 * their picture comes in, and that its cycles start with the Clip.
 */
export const useRefusals = (entries: readonly ScreenUse[]): readonly Refusal[] => {
  return Array.flatMap(entries, ({ crossing, isResynced }, index) => {
    const crossingRefusal = Option.map(Option.fromUndefinedOr(crossing), () => {
      return refusedBy('clip-crossing', {
        issue: 'the pictures of a Clip come in as its crossing and its fade in say',
        path: ['entries', index, 'crossing'],
      });
    });

    const resyncRefusal = Option.map(Option.fromUndefinedOr(isResynced), () => {
      return refusedBy('clip-resync', {
        issue: 'the cycles of a Clip start with it, or as far in as its offset says',
        path: ['entries', index, 'isResynced'],
      });
    });

    return Array.getSomes([crossingRefusal, resyncRefusal]);
  });
};

/**
 * A Clip of the Screens, as far as how it comes in goes.
 */
interface Crossing {
  readonly crossing: string;
  readonly fadeInBeats: number;
}

/**
 * Whether a cut takes no time, or why not.
 */
export const cutRefusal = ({ crossing, fadeInBeats }: Crossing) => {
  if (crossing !== 'cut') {
    return true;
  }

  return (
    fadeInBeats === 0 ||
    refusedBy('cut-has-no-fade', {
      issue: `a cut takes no time, and the fade in takes ${fadeInBeats} beats`,
      path: ['fadeInBeats'],
    })
  );
};
