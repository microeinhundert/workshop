import { MOST_PRESETS, MOST_STORED_DRAWINGS } from '@microeinhundert/perihelion-remote-control';
import { Schema, Tuple } from 'effect';

import { actOf, MOST_ACTS } from '#src/shared/model/act.ts';
import { formatVersion } from '#src/shared/model/format-version.ts';
import { laneWith } from '#src/shared/model/lane.ts';
import { refusedBy } from '#src/shared/model/refusal.ts';
import { actRefusals, clipRefusals, confettiRefusals, effectLaneRefusals } from '#src/shared/model/score-clips.ts';
import type { ScoreParts } from '#src/shared/model/score-parts.ts';
import { broughtRefusals, type Naming, paletteNameRefusals, presetStackRefusals, referenceRefusals } from '#src/shared/model/score-references.ts';
import { STAGE_PARTS } from '#src/shared/model/stage-parts.ts';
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
 * The checks of the presets and drawings a Score brings, and of the names it gives them by.
 */
const NAME_CHECKS = Tuple.make(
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
 * The fields of a Score.
 */
const scoreFields = (parts: ScoreParts) => {
  return {
    ...broughtFields(parts),
    acts: Schema.Array(actOf(parts)).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_ACTS)).annotate({
      description: 'Its Acts, one after another from the Show’s start. The Show ends with its Track: the last Act goes on until then, and what lies later is not played.',
    }),
    lanes: Schema.Array(laneWith(parts)).check(Schema.isMaxLength(MOST_LANES)).annotate({
      description: 'Its Lanes, the lowest first. Several may play one group: a later one wins, channel by channel.',
    }),
    track: TrackId.annotate({
      description: 'The Track it is written for, by its ID.',
    }),
    version: formatVersion(SCORE_VERSION),
  };
};

/**
 * A Score, its entries and presets in one form of what it takes from the client.
 */
export const scoreWith = (parts: ScoreParts) => {
  return Schema.Struct(scoreFields(parts))
    .check(
      Schema.makeFilter(({ acts }) => {
        return actRefusals(acts);
      }),
      Schema.makeFilter(({ acts, lanes }) => {
        return clipRefusals(lanes, acts);
      }),
      Schema.makeFilter(({ lanes }) => {
        return effectLaneRefusals(lanes);
      }),
      Schema.makeFilter(({ lanes }) => {
        return confettiRefusals(lanes);
      }),
      ...NAME_CHECKS,
    )
    .pipe(
      Schema.encodeKeys({
        acts: 'Acts',
        colourPresets: 'ColourPresets',
        drawings: 'Drawings',
        lanes: 'Lanes',
        screenPresets: 'ScreenPresets',
        track: 'Track',
        version: 'Version',
      }),
    );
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
