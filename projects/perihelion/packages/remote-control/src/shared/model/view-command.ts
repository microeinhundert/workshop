// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Degrees, PitchDegrees, ViewZoom } from '#src/shared/model/desk-measures.ts';
import { StageView } from '#src/shared/model/stage-view.ts';

/**
 * Where a person watches the Stage from (`setView`): the View, the turn and the tilt added to
 * it in degrees (positive to the left and up), and the zoom. A field's `default` is what the
 * stage takes where a request leaves the field out; the client always writes every field.
 */
export const ViewCommand = Schema.Struct({
  pitch: PitchDegrees.annotate({
    default: PitchDegrees.make(0),
    description: 'Tilt added to the View’s own, degrees. Positive looks up.',
  }),
  view: StageView.annotate({
    default: 'floor',
    description: 'The View to watch from.',
  }),
  yaw: Degrees.annotate({
    default: Degrees.make(0),
    description: 'Turn added to the View’s own, degrees. Positive turns to the left.',
  }),
  zoom: ViewZoom.annotate({
    default: ViewZoom.make(1),
    description: 'The zoom: it multiplies the lens’s focal length, so 2 shows half the height of the View.',
  }),
});

/**
 * Where a person watches the Stage from.
 */
export type ViewCommand = typeof ViewCommand.Type;
