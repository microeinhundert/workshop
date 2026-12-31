import { MOST_ACTS, MOST_PRESETS, MOST_STORED_DRAWINGS } from '@microeinhundert/perihelion-remote-control';
import { Schema, Tuple } from 'effect';

import { actOf } from '#src/shared/model/act.ts';
import { ByHand, byHandRefusals, type Marked } from '#src/shared/model/by-hand.ts';
import { formatVersion } from '#src/shared/model/format-version.ts';
import { laneWith } from '#src/shared/model/lane.ts';
import { lookOf } from '#src/shared/model/look.ts';
import { refusedBy } from '#src/shared/model/refusal.ts';
import { actRefusals, clipCountRefusal, clipRefusals, confettiRefusals, effectLaneRefusals, laneRefusals } from '#src/shared/model/score-clips.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { broughtRefusals, type Naming, paletteNameRefusals, presetStackRefusals, referenceRefusals } from '#src/shared/model/score-references.ts';
import { Song } from '#src/shared/model/song.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
import { storedPositionOf } from '#src/shared/model/stored-position.ts';
import { lookRefusals, positionRefusals, storedRefusals } from '#src/shared/model/stored-references.ts';
import { TrackId } from '#src/shared/model/track-id.ts';

/**
 * The version of the format of a Score.
 */
export const SCORE_VERSION = 1;

/**
 * The most Lanes of a Score.
 */
const MOST_LANES = 128;

/**
 * The check that a Score has no more Clips than it may. It ends the checks where
 * it refuses, since each of the others goes through all the Clips.
 */
const CLIP_COUNT = Schema.makeFilter(
  ({ lanes }: Pick<Naming, 'lanes'>) => {
    return clipCountRefusal(lanes);
  },
  undefined,
  true,
);

/**
 * The checks of the presets, drawings, stored positions and Looks a Score brings, and of the names it gives them by.
 */
const NAME_CHECKS = Tuple.make(
  Schema.makeFilter(storedRefusals),
  Schema.makeFilter(positionRefusals),
  Schema.makeFilter(lookRefusals),
  Schema.makeFilter(byHandRefusals),
  Schema.makeFilter(broughtRefusals),
  Schema.makeFilter(({ colourPresets }: Naming) => {
    return paletteNameRefusals(colourPresets);
  }),
  Schema.makeFilter(referenceRefusals),
  Schema.makeFilter(presetStackRefusals),
);

/**
 * The presets and drawings a Score brings.
 */
const broughtFields = ({ colourPreset, drawing, screenPreset }: ScoreParts) => {
  return {
    colourPresets: Schema.Array(colourPreset).check(Schema.isMaxLength(MOST_PRESETS)).annotate({
      description: 'The colour presets its Clips name, beside the palette’s `Key` and `Accent`. They are apart from those a program stores on the Desk.',
    }),
    drawings: Schema.Array(drawing).check(Schema.isMaxLength(MOST_STORED_DRAWINGS)).annotate({
      description: 'The drawings its pictures name. They are apart from those a program stores on the Desk.',
    }),
    screenPresets: Schema.Array(screenPreset).check(Schema.isMaxLength(MOST_PRESETS)).annotate({
      description: 'The screen presets its Clips name. They are apart from those a program stores on the Desk.',
    }),
  };
};

/**
 * The stored positions and the Looks a Score brings, and what a person did to all of it.
 */
const storedFields = (parts: ScoreParts) => {
  return {
    byHand: ByHand.annotate({
      description: 'What a person changed and removed, by name. The Stage does not read it.',
    }).pipe(Schema.optionalKey),
    looks: Schema.Array(lookOf(parts)).check(Schema.isMaxLength(MOST_PRESETS)).annotate({
      description: 'The Looks its Clips play.',
    }),
    positions: Schema.Array(storedPositionOf(parts)).check(Schema.isMaxLength(MOST_PRESETS)).annotate({
      description: 'The stored positions that its Clips and its Looks send heads to.',
    }),
  };
};

/**
 * The fields of a Score.
 */
const scoreFields = (parts: ScoreParts) => {
  return {
    ...broughtFields(parts),
    ...storedFields(parts),
    acts: Schema.Array(actOf(parts)).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_ACTS)).annotate({
      description: 'Its Acts, one after another from the Show’s start. The Show ends with its Track: the last Act goes on until then, and what lies later is not played.',
    }),
    lanes: Schema.Array(laneWith(parts)).check(Schema.isMaxLength(MOST_LANES)).annotate({
      description: 'Its Lanes, the lowest first. Several may play one group: a later one wins, channel by channel.',
    }),
    song: Song.annotate({
      description: 'The song it is written for, in words for people. The Stage does not read it.',
    }),
    track: TrackId.annotate({
      description: 'The Track it is written for, by its ID.',
    }),
    version: formatVersion(SCORE_VERSION),
  };
};

/**
 * The names of the fields of a Score.
 */
const SCORE_NAMES = {
  acts: 'Acts',
  byHand: 'ByHand',
  colourPresets: 'ColourPresets',
  drawings: 'Drawings',
  lanes: 'Lanes',
  looks: 'Looks',
  positions: 'Positions',
  screenPresets: 'ScreenPresets',
  song: 'Song',
  track: 'Track',
  version: 'Version',
} as const satisfies { readonly [Key in 'acts' | 'lanes' | 'song' | 'track' | 'version' | keyof Marked]: string };

/**
 * A Score, its entries and presets in one form of what it takes from the client.
 */
export const scoreWith = (parts: ScoreParts) => {
  return Schema.Struct(scoreFields(parts))
    .check(
      CLIP_COUNT,
      Schema.makeFilter(({ acts }) => {
        return actRefusals(acts);
      }),
      Schema.makeFilter(({ acts, lanes }) => {
        return clipRefusals(lanes, acts);
      }),
      Schema.makeFilter(({ acts, lanes }) => {
        return laneRefusals(lanes, acts);
      }),
      Schema.makeFilter(({ lanes }) => {
        return effectLaneRefusals(lanes);
      }),
      Schema.makeFilter(({ lanes }) => {
        return confettiRefusals(lanes);
      }),
      ...NAME_CHECKS,
    )
    .pipe(Schema.encodeKeys(SCORE_NAMES));
};

/**
 * The program a Show plays over a Track: its Acts, the presets and drawings it brings, and
 * its Clips on their Lanes. Its JSON is what the Stage reads.
 */
export const Score = scoreWith(STAGE_PARTS);

/**
 * The program a Show plays over a Track.
 */
export type Score = typeof Score.Type;

/**
 * An Act of a Score.
 */
export type Act = Score['acts'][number];

/**
 * A Score for one Track: it refuses one that is written for another.
 */
export const scoreFor = (track: TrackId) => {
  return Score.check(
    Schema.makeFilter((score) => {
      return (
        score.track === track ||
        refusedBy('same-track', {
          issue: `the Score is written for another Track than ${track}`,
          path: ['track'],
        })
      );
    }),
  );
};
