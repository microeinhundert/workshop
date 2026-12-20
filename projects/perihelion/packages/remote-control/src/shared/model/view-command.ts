import { Schema } from 'effect';

import { Degrees, PitchDegrees, ViewZoom } from '#src/shared/model/desk-measures.ts';
import { StageView } from '#src/shared/model/stage-view.ts';

/**
 * Where a person watches the Stage from (`setView`): the View, the turn and the tilt added to it in degrees (positive
 * to the left and up), and the zoom.
 */
export const ViewCommand = Schema.Struct({
  pitch: PitchDegrees,
  view: StageView,
  yaw: Degrees,
  zoom: ViewZoom,
});

/**
 * Where a person watches the Stage from.
 */
export type ViewCommand = typeof ViewCommand.Type;
