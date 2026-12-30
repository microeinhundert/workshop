import { Function, Schema, Struct } from 'effect';

import { StageView } from '#src/shared/model/stage-view.ts';
import { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * `EPerihelionView` by the names Remote Control and the stage's command line read and
 * write (each enumerator's display name is its name), decoded to the View it names.
 */
export const UnrealView = Schema.Literals(['Floor', 'InCrowd', 'Crane', 'Booth', 'Stage', 'Hall', 'FrontRow']).transform(StageView.literals);

/**
 * `FPerihelionViewCommand`, the command of `SetView`.
 */
export const WireViewCommand = ViewCommand.mapFields(
  Struct.evolve({
    view: Function.constant(UnrealView),
  }),
).pipe(
  Schema.encodeKeys({
    pitch: 'Pitch',
    view: 'View',
    yaw: 'Yaw',
    zoom: 'Zoom',
  }),
);
