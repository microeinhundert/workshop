import { Schema } from 'effect';

import { StageView } from '#src/shared/model/stage-view.ts';

/**
 * `EPerihelionView` by the names Remote Control and the stage's command line read and write (each enumerator's display
 * name is its name), decoded to the View it names.
 */
export const UnrealView = Schema.Literals(['Floor', 'InCrowd', 'Crane', 'Booth', 'Solo', 'Stage', 'Hall', 'FrontRow']).transform(StageView.literals);
