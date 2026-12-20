import { Schema } from 'effect';

import { StageView } from '#src/shared/model/stage-view.ts';

/**
 * The original's zoom, its mouse wheel's range: 1 shows the View's own field of view, 7 a seventh of it.
 */
const Zoom = Schema.Finite.check(
  Schema.isBetween({
    maximum: 7,
    minimum: 1,
  }),
);

/**
 * Where a person watches the Stage from (`SetView`): the View, the turn and tilt added to it in radians as the
 * original's mouse drag adds them, and the zoom.
 */
export const ViewCommand = Schema.Struct({
  pitch: Schema.Finite,
  view: StageView,
  yaw: Schema.Finite,
  zoom: Zoom,
});

/**
 * Where a person watches the Stage from.
 */
export type ViewCommand = typeof ViewCommand.Type;
