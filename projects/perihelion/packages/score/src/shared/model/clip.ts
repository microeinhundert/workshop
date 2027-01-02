import { ConfettiPieces, CrossingBeats, JetMask, Level, PANEL_COUNT } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

import { cutRefusal, fadeRefusal, reactionRefusal, useRefusals } from '#src/shared/model/clip-checks.ts';
import { entriesOf } from '#src/shared/model/clip-entries.ts';
import { Reaction } from '#src/shared/model/reaction.ts';
import { saidRefusals } from '#src/shared/model/said-values.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { ClipBeats, FadeBeats, OffsetBeats, ShowBeat } from '#src/shared/model/show-time.ts';
import { LookName } from '#src/shared/model/stored-names.ts';
import { WrittenId } from '#src/shared/model/written-id.ts';

/**
 * What a Clip is known by in its Score.
 */
export const ClipId = WrittenId.pipe(Schema.brand('ClipId'));

/**
 * What a Clip is known by in its Score.
 */
export type ClipId = typeof ClipId.Type;

/**
 * What every Clip has: its ID, where it lies, and whose it is.
 */
const PLACE = {
  id: ClipId.annotate({
    description: 'What the Clip is known by. No other Clip of the Score has it.',
  }),
  isChangedByHand: Schema.Boolean.annotate({
    description: 'Whether a person changed it. A program that writes Scores leaves such a Clip as it is, and what it names.',
  }),
  lengthBeats: ClipBeats.annotate({
    description: 'How long it lasts, beats. It ends before the next Clip of its Lane starts, or as that starts.',
  }),
  startBeat: ShowBeat.annotate({
    description: 'The beat it starts on, counted from the Show’s start. Its phasers count from here, so a Clip that is moved plays the same.',
  }),
};

/**
 * The names of the fields every Clip has.
 */
const PLACE_NAMES = {
  id: 'Id',
  isChangedByHand: 'bIsChangedByHand',
  lengthBeats: 'LengthBeats',
  startBeat: 'StartBeat',
} as const satisfies { readonly [Key in keyof typeof PLACE]: string };

/**
 * How a Clip goes over from what is below it and back to that.
 */
const FADES = {
  fadeInBeats: FadeBeats.annotate({
    description: 'How long it takes to come in, beats, from its start on: over what the Lanes below show, or over the Clip before where the two touch and that has no fade out.',
  }),
  fadeOutBeats: FadeBeats.annotate({
    description: 'How long it takes to go out, beats, up to its end. The two fades are no longer than the Clip together.',
  }),
  fadeRampBeats: FadeBeats.annotate({
    description:
      'How long each of its fades takes to reach its pace, and to come to rest again, beats: a soft start and a soft end, as a hoist has them. Half of a fade is the softest, and more is as half. Left out, a fade runs at one pace from its first beat to its last.',
  }).pipe(Schema.optionalKey),
};

/**
 * How far into what it plays a Clip starts.
 */
const offsetBeats = OffsetBeats.annotate({
  description: 'How far into its phasers and cycles it starts, beats: the second half of a Clip that was cut goes on where the first ends. Left out, it starts at their beginning.',
}).pipe(Schema.optionalKey);

/**
 * The names of the fields of a Clip that fades and holds entries.
 */
const FADING_NAMES = {
  ...PLACE_NAMES,
  entries: 'Entries',
  fadeInBeats: 'FadeInBeats',
  fadeOutBeats: 'FadeOutBeats',
  fadeRampBeats: 'FadeRampBeats',
} as const satisfies { readonly [Key in 'entries' | keyof typeof FADES | keyof typeof PLACE]: string };

/**
 * The names of the fields of a Clip that has a clock of its own and may answer the music.
 */
const PLAYED_NAMES = {
  ...FADING_NAMES,
  offsetBeats: 'OffsetBeats',
  reaction: 'Reaction',
} as const satisfies { readonly [Key in 'offsetBeats' | 'reaction' | keyof typeof FADING_NAMES]: string };

/**
 * How a Clip may answer the music.
 */
const reaction = Reaction.annotate({
  description: 'How it answers the Onsets or the energy of the music. Left out, it plays the same whatever the music does.',
}).pipe(Schema.optionalKey);

/**
 * A Clip, as far as what it plays goes.
 */
interface Playing {
  readonly entries: Schema.JsonArray;
}

/**
 * The check that the entries of a Clip say something, in numbers the Stage can count with. It
 * is the Clip's and not the list's, since the reference of the fields reads no check of a field.
 */
const SAYS_SOMETHING = Schema.makeFilter(({ entries }: Playing) => {
  return saidRefusals(entries, ['entries']);
});

/**
 * A Clip of lights: heads, lasers, Strobes or Pixel lines.
 */
export const lightClipOf = <Entry extends Schema.Json>(entry: Schema.Codec<Entry, unknown>) => {
  return Schema.Struct({
    ...PLACE,
    ...FADES,
    entries: entriesOf(entry),
    offsetBeats,
    reaction,
  })
    .check(SAYS_SOMETHING, Schema.makeFilter(fadeRefusal), Schema.makeFilter(reactionRefusal))
    .pipe(Schema.encodeKeys(PLAYED_NAMES));
};

/**
 * A Clip of trusses, which answer no music: their hoists are too slow for it.
 */
export const trussClipOf = <Entry extends Schema.Json>(entry: Schema.Codec<Entry, unknown>) => {
  return Schema.Struct({
    ...PLACE,
    ...FADES,
    entries: entriesOf(entry),
  })
    .check(SAYS_SOMETHING, Schema.makeFilter(fadeRefusal))
    .pipe(Schema.encodeKeys(FADING_NAMES));
};

/**
 * A Clip of the Screens, whose fade in is a crossing.
 */
export const screensClipOf = ({ crossingKind, screenUse }: ScoreParts) => {
  return Schema.Struct({
    ...PLACE,
    ...FADES,
    crossing: crossingKind.annotate({
      description: 'How its pictures come in over what the panels showed before, for as long as the fade in. A `Cut` has a fade in of 0.',
    }),
    entries: entriesOf(screenUse, PANEL_COUNT),
    fadeInBeats: CrossingBeats.annotate({
      description: 'How long its pictures take to come in, beats, from its start on.',
    }),
    offsetBeats,
    reaction,
  })
    .check(
      SAYS_SOMETHING,
      Schema.makeFilter(fadeRefusal),
      Schema.makeFilter(reactionRefusal),
      Schema.makeFilter(cutRefusal),
      Schema.makeFilter(({ entries }) => {
        return useRefusals(entries, 'entries');
      }),
    )
    .pipe(
      Schema.encodeKeys({
        ...PLAYED_NAMES,
        crossing: 'Crossing',
      }),
    );
};

/**
 * The names of the fields of a Clip that plays a Look.
 */
const LOOK_CLIP_NAMES = {
  ...PLACE_NAMES,
  crossing: 'Crossing',
  fadeInBeats: 'FadeInBeats',
  fadeOutBeats: 'FadeOutBeats',
  fadeRampBeats: 'FadeRampBeats',
  look: 'Look',
  offsetBeats: 'OffsetBeats',
  reaction: 'Reaction',
} as const satisfies { readonly [Key in 'crossing' | 'look' | 'offsetBeats' | 'reaction' | keyof typeof FADES | keyof typeof PLACE]: string };

/**
 * A Clip that plays a Look. Whether its reaction finds something to change
 * there is the Score's to check, which has the Look.
 */
export const lookClipOf = ({ crossingKind }: ScoreParts) => {
  return Schema.Struct({
    ...PLACE,
    ...FADES,
    crossing: crossingKind
      .annotate({
        default: 'cross',
        description: 'How the pictures of the Look come in, for as long as the fade in. A `Cut` has a fade in of 0.',
      })
      .pipe(Schema.optionalKey),
    fadeInBeats: CrossingBeats.annotate({
      description: 'How long the Look takes to come in, beats, from its start on.',
    }),
    look: LookName.annotate({
      description: 'The Look it plays, one that the Score brings.',
    }),
    offsetBeats,
    reaction,
  })
    .check(Schema.makeFilter(fadeRefusal), Schema.makeFilter(cutRefusal))
    .pipe(Schema.encodeKeys(LOOK_CLIP_NAMES));
};

/**
 * A Clip of an effect that is on or off, which has no fade: the
 * devices fire at its start and stop at its end.
 */
export const EffectClip = Schema.Struct(PLACE).pipe(Schema.encodeKeys(PLACE_NAMES));

/**
 * A Clip of the flames.
 */
export const FlamesClip = Schema.Struct({
  ...PLACE,
  flameLevel: Level.annotate({
    description: 'How bright the fireballs are, and with it how high they burn: 0 is none, 1 is full. Left out, they burn at their full.',
  }).pipe(Schema.optionalKey),
}).pipe(
  Schema.encodeKeys({
    ...PLACE_NAMES,
    flameLevel: 'FlameLevel',
  }),
);

/**
 * A Clip of the CO2 jets.
 */
export const JetsClip = Schema.Struct({
  ...PLACE,
  jetMask: JetMask.annotate({
    description: 'Which CO2 jets blast, as a sum: 1, 2 and 4 for the three on the audience’s left from the centre out, 8, 16 and 32 for the three on the right. Left out, all six blast.',
  }).pipe(Schema.optionalKey),
}).pipe(
  Schema.encodeKeys({
    ...PLACE_NAMES,
    jetMask: 'JetMask',
  }),
);

/**
 * A Clip of the confetti.
 */
export const ConfettiClip = Schema.Struct({
  ...PLACE,
  confettiPieces: ConfettiPieces.annotate({
    description: 'How many pieces the cannons throw together. Left out, they throw 500000.',
  }).pipe(Schema.optionalKey),
}).pipe(
  Schema.encodeKeys({
    ...PLACE_NAMES,
    confettiPieces: 'ConfettiPieces',
  }),
);

/**
 * Where a Clip lies.
 */
export interface Placed {
  readonly id: ClipId;
  readonly lengthBeats: number;
  readonly startBeat: number;
}
