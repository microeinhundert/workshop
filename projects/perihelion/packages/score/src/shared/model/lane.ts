import { GapColumn, type LaserBank } from '@microeinhundert/perihelion-remote-control';
import { Predicate, Schema, Tuple } from 'effect';

import { orderRefusals, type Span } from '#src/shared/model/clip-order.ts';
import { ConfettiClip, EffectClip, FlamesClip, JetsClip, lightClipOf, lookClipOf, type Placed, screensClipOf, trussClipOf } from '#src/shared/model/clip.ts';
import { headEntryOf } from '#src/shared/model/head-entry.ts';
import { KeptEmpty, keptRefusals } from '#src/shared/model/kept-empty.ts';
import { fixtureRefusals, laserRefusals, screensRefusals } from '#src/shared/model/lane-group.ts';
import { refusedBy } from '#src/shared/model/refusal.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { WrittenId } from '#src/shared/model/written-id.ts';

/**
 * What a Lane is known by in its Score.
 */
const LaneId = WrittenId.pipe(Schema.brand('LaneId'));

/**
 * What a Lane is known by in its Score.
 */
export type LaneId = typeof LaneId.Type;

/**
 * The names of the fields every Lane has.
 */
const LANE_NAMES = {
  clips: 'Clips',
  id: 'Id',
  keptEmpty: 'KeptEmpty',
  kind: 'Kind',
} as const satisfies { readonly [Key in 'clips' | 'id' | 'keptEmpty' | 'kind']: string };

/**
 * What every Lane has beside its kind: its ID, its Clips and the beats that stay without one.
 */
const heldFields = <Held extends Schema.Top>(clip: Held) => {
  return {
    clips: Schema.Array(clip).annotate({
      description: 'Its Clips, in the order of their beats. They may touch and never overlap.',
    }),
    id: LaneId.annotate({
      description: 'What the Lane is known by. No other Lane of the Score has it.',
    }),
    keptEmpty: KeptEmpty.annotate({
      description: 'The beats that a person took a Clip from, in order. A program that writes Scores lays none there, and the Stage does not read them.',
    }).pipe(Schema.optionalKey),
  };
};

/**
 * A Lane, as far as what lies on it goes.
 */
interface Holding {
  readonly clips: readonly Placed[];
  readonly keptEmpty?: readonly Span[];
}

/**
 * The check that the Clips of a Lane stand one after another, and what is kept empty beside them.
 */
const IN_ORDER = Schema.makeFilter((lane: Holding) => {
  return [...orderRefusals(lane.clips), ...keptRefusals(lane)];
});

/**
 * What a Lane is that its kind alone says the group of.
 */
interface PlainLane<Kind, Held> {
  readonly clip: Held;
  readonly description: string;
  readonly kind: Kind;

  /**
   * The kind as the Stage reads it.
   */
  readonly written: string;
}

/**
 * A Lane that its kind alone says the group of.
 */
const plainLane = <const Kind extends string, Held extends Schema.Codec<Placed, unknown>>({ clip, description, kind, written }: PlainLane<Kind, Held>) => {
  return Schema.Struct({
    ...heldFields(clip),
    kind: Schema.Literal(written).transform(kind).annotate({
      description,
    }),
  })
    .check(IN_ORDER)
    .pipe(Schema.encodeKeys(LANE_NAMES));
};

/**
 * A Lane of a group of heads.
 */
const fixturesLane = (parts: ScoreParts) => {
  return Schema.Struct({
    ...heldFields(lightClipOf(headEntryOf(parts))),
    group: parts.fixtureGroup.annotate({
      description: 'The group it plays. Every entry of its Clips names the same one.',
    }),
    kind: Schema.Literal('Fixtures').transform('fixtures').annotate({
      description: 'A group of heads.',
    }),
  })
    .check(
      IN_ORDER,
      Schema.makeFilter(({ clips, group }) => {
        return fixtureRefusals(group, clips);
      }),
    )
    .pipe(
      Schema.encodeKeys({
        ...LANE_NAMES,
        group: 'Group',
      }),
    );
};

/**
 * What a Lane of lasers may play.
 */
interface LasersPlayed {
  readonly bank?: LaserBank;
  readonly gap?: GapColumn;
}

/**
 * The check that a Lane of lasers says once what it plays. It ends the checks where
 * it refuses: no entry can be held to what the Lane plays before that is known.
 */
const PLAYS_ONE = Schema.makeFilter(
  ({ bank, gap }: LasersPlayed) => {
    return (
      Predicate.isUndefined(bank) !== Predicate.isUndefined(gap) ||
      refusedBy('laser-lane', {
        issue: 'a Lane of lasers plays a bank or a gap column, one of the two',
        path: ['bank'],
      })
    );
  },
  undefined,
  true,
);

/**
 * The fields of a Lane of lasers.
 */
const lasersFields = ({ laserBank, laserEntry }: ScoreParts) => {
  return {
    ...heldFields(lightClipOf(laserEntry)),
    bank: laserBank
      .annotate({
        description: 'The bank it plays, in place of a gap column.',
      })
      .pipe(Schema.optionalKey),
    gap: GapColumn.annotate({
      description: 'The gap column it plays, counted from the audience’s left, in place of a bank.',
    }).pipe(Schema.optionalKey),
    kind: Schema.Literal('Lasers').transform('lasers').annotate({
      description: 'A bank of laser projectors, or the two of one gap column.',
    }),
  };
};

/**
 * A Lane of a bank of lasers, or of one gap column.
 */
const lasersLane = (parts: ScoreParts) => {
  return Schema.Struct(lasersFields(parts))
    .check(
      IN_ORDER,
      PLAYS_ONE,
      Schema.makeFilter((lane) => {
        return laserRefusals(lane, lane.clips);
      }),
    )
    .pipe(
      Schema.encodeKeys({
        ...LANE_NAMES,
        bank: 'Bank',
        gap: 'Gap',
      }),
    );
};

/**
 * A Lane of a group of LED panels.
 */
const screensLane = (parts: ScoreParts) => {
  return Schema.Struct({
    ...heldFields(screensClipOf(parts)),
    kind: Schema.Literal('Screens').transform('screens').annotate({
      description: 'A group of LED panels.',
    }),
    surfaces: parts.surfaces.annotate({
      description: 'The group of panels it plays. Every entry of its Clips names the same one; in a Lane of `All` an entry may name any.',
    }),
  })
    .check(
      IN_ORDER,
      Schema.makeFilter(({ clips, surfaces }) => {
        return screensRefusals(surfaces, clips);
      }),
    )
    .pipe(
      Schema.encodeKeys({
        ...LANE_NAMES,
        surfaces: 'Surfaces',
      }),
    );
};

/**
 * The Lanes of the effects.
 */
const EFFECT_LANES = Tuple.make(
  plainLane({
    clip: FlamesClip,
    description: 'The burst of the flame units.',
    kind: 'flames',
    written: 'Flames',
  }),
  plainLane({
    clip: EffectClip,
    description: 'The sparks the flame units throw.',
    kind: 'sparks',
    written: 'Sparks',
  }),
  plainLane({
    clip: JetsClip,
    description: 'The blast of the CO2 jets.',
    kind: 'jets',
    written: 'Jets',
  }),
  plainLane({
    clip: EffectClip,
    description: 'The bed of smoke over the deck.',
    kind: 'smoke-bed',
    written: 'SmokeBed',
  }),
  plainLane({
    clip: EffectClip,
    description: 'The columns of smoke along the stage lip.',
    kind: 'smoke-columns',
    written: 'SmokeColumns',
  }),
  plainLane({
    clip: ConfettiClip,
    description: 'The shot of the confetti cannons, one in a Show at most.',
    kind: 'confetti',
    written: 'Confetti',
  }),
);

/**
 * The Lanes of the trusses that move.
 */
const trussLanes = ({ flownEntry, railEntry }: ScoreParts) => {
  return Tuple.make(
    plainLane({
      clip: trussClipOf(railEntry),
      description: 'The Rails.',
      kind: 'rails',
      written: 'Rails',
    }),
    plainLane({
      clip: trussClipOf(flownEntry),
      description: 'The Flown battens.',
      kind: 'flown',
      written: 'Flown',
    }),
  );
};

/**
 * The Lanes of the lights under the roof.
 */
const roofLanes = ({ pixelLineEntry, strobeEntry }: ScoreParts) => {
  return Tuple.make(
    plainLane({
      clip: lightClipOf(strobeEntry),
      description: 'The Strobes under the roof.',
      kind: 'strobes',
      written: 'Strobes',
    }),
    plainLane({
      clip: lightClipOf(pixelLineEntry),
      description: 'The Pixel lines.',
      kind: 'pixel-lines',
      written: 'PixelLines',
    }),
  );
};

/**
 * A Lane of Looks.
 */
const looksLane = (parts: ScoreParts) => {
  return plainLane({
    clip: lookClipOf(parts),
    description: 'Looks that the Score brings, each for as much of the Stage as it sets.',
    kind: 'looks',
    written: 'Looks',
  });
};

/**
 * A Lane, its entries in one form of the parts of a Score: the
 * Clips of one group of the Rig, of Looks or of one effect.
 */
export const laneWith = (parts: ScoreParts) => {
  return Schema.Union([fixturesLane(parts), ...trussLanes(parts), lasersLane(parts), ...roofLanes(parts), screensLane(parts), looksLane(parts), ...EFFECT_LANES], {
    mode: 'oneOf',
  });
};

/**
 * The Clips of one group of the Rig, of Looks or of one effect.
 */
export const Lane = laneWith(STAGE_PARTS);

/**
 * The Clips of one group of the Rig, of Looks or of one effect.
 */
export type Lane = typeof Lane.Type;

/**
 * A Clip of a Lane of any kind.
 */
export type Clip = Lane['clips'][number];
