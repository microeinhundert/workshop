import { between, Level } from '@microeinhundert/perihelion-remote-control';
import { Array, Number, Predicate, Schema } from 'effect';

import { refusedBy } from '#src/shared/model/refusal.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { ShowBeat, WholeBeats } from '#src/shared/model/show-time.ts';
import { WrittenId } from '#src/shared/model/written-id.ts';

/**
 * The most Acts of a Score.
 */
export const MOST_ACTS = 64;

/**
 * What an Act is known by in its Score.
 */
export const ActId = WrittenId.pipe(Schema.brand('ActId'));

/**
 * What an Act is known by in its Score.
 */
export type ActId = typeof ActId.Type;

/**
 * How far a camera's Ride opens it, stops.
 */
const Ride = Schema.Finite.check(between(0, 2)).pipe(Schema.brand('Ride'));

/**
 * Where the drop lands in each phrase of an Act, and what it does.
 */
const Drop = Schema.Struct({
  beat: ShowBeat.annotate({
    description: 'The beat of the phrase it lands on, counted from the phrase’s start.',
  }),
  lift: Level.annotate({
    description: 'The energy it adds to the Act’s own from there to the end of the phrase. The two are 1 at most together.',
  }),
}).pipe(
  Schema.encodeKeys({
    beat: 'Beat',
    lift: 'Lift',
  }),
);

/**
 * How long an Act is and how it is cut.
 */
const LENGTHS = {
  beats: WholeBeats.annotate({
    description: 'How long it is, beats.',
  }),
  drop: Drop.annotate({
    description: 'Its drop, which each of its phrases has at the same beat. Left out, it has none.',
  }).pipe(Schema.optionalKey),
  id: ActId.annotate({
    description: 'What the Act is known by. No other Act of the Score has it.',
  }),
  isChangedByHand: Schema.Boolean.annotate({
    description: 'Whether a person changed it. A program that writes Scores leaves such an Act as it is, but not the Clips in it.',
  }),
  phraseBeats: WholeBeats.annotate({
    description: 'How long each of its phrases is, beats. The first starts with the Act, and the last ends with it.',
  }),
};

/**
 * What an Act asks of those who follow the music on their own: the crowd, the performer and the cameras.
 */
const FOLLOWED = {
  audienceRide: Ride.annotate({
    description: 'How far open it asks for the cameras that look at the audience and across the deck, stops: Booth, Stage and Hall.',
  }),
  energy: Level.annotate({
    description: 'The energy it gives the crowd before a drop: 0 is calm, 1 is wild.',
  }),
  isCheered: Schema.Boolean.annotate({
    description: 'Whether the performer throws a hand up in it, where the crowd has the energy.',
  }),
  wallRide: Ride.annotate({
    description: 'How far open it asks for the cameras that look at the LED wall, stops: Floor and Crane.',
  }),
};

/**
 * The names of the fields of an Act.
 */
const ACT_NAMES = {
  audienceRide: 'AudienceRide',
  beats: 'Beats',
  drop: 'Drop',
  energy: 'Energy',
  id: 'Id',
  isChangedByHand: 'bIsChangedByHand',
  isCheered: 'bIsCheered',
  palette: 'Palette',
  phraseBeats: 'PhraseBeats',
  wallRide: 'WallRide',
} as const satisfies { readonly [Key in 'palette' | keyof typeof FOLLOWED | keyof typeof LENGTHS]: string };

/**
 * The two colours of an Act.
 */
const paletteOf = ({ lightColour }: ScoreParts) => {
  return Schema.Struct({
    primary: lightColour.annotate({
      description: 'The key colour. A colour follows it by the preset `Key`.',
    }),
    secondary: lightColour.annotate({
      description: 'The accent colour. A colour follows it by the preset `Accent`.',
    }),
  }).pipe(
    Schema.encodeKeys({
      primary: 'Primary',
      secondary: 'Secondary',
    }),
  );
};

/**
 * An Act, as far as its drop goes.
 */
interface Dropping {
  readonly drop?: typeof Drop.Type;
  readonly energy: number;
  readonly phraseBeats: number;
}

/**
 * Whether the drop of an Act lands in its phrases and lifts no higher than the energy goes, or why not.
 */
const dropRefusal = ({ drop, energy, phraseBeats }: Dropping) => {
  if (Predicate.isUndefined(drop)) {
    return true;
  }

  if (drop.beat >= phraseBeats) {
    return refusedBy('drop-in-phrase', {
      issue: `the drop lands within the phrase, which is ${phraseBeats} beats long`,
      path: ['drop', 'beat'],
    });
  }

  return (
    energy + drop.lift <= 1 ||
    refusedBy('drop-lift', {
      issue: `a drop lifts the energy to 1 at most, and the Act has ${energy} without it`,
      path: ['drop', 'lift'],
    })
  );
};

/**
 * An Act, its colours in one form of the parts of a Score.
 */
export const actOf = (parts: ScoreParts) => {
  return Schema.Struct({
    ...FOLLOWED,
    ...LENGTHS,
    palette: paletteOf(parts).annotate({
      description: 'Its two colours, which every colour that follows the palette shows.',
    }),
  })
    .check(Schema.makeFilter(dropRefusal))
    .pipe(Schema.encodeKeys(ACT_NAMES));
};

/**
 * An Act, as far as its length goes.
 */
export interface Lasting {
  readonly beats: number;
}

/**
 * How long some Acts are together, beats.
 */
export const showBeats = (acts: readonly Lasting[]) => {
  return Number.sumAll(
    Array.map(acts, ({ beats }) => {
      return beats;
    }),
  );
};
