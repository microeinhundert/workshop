import { Schema } from 'effect';

import { ActIndex, NonNegative, ShowSeconds } from '#src/shared/model/show-measures.ts';
import { ControlSource } from '#src/shared/model/stage-control.ts';
import { StageView } from '#src/shared/model/stage-view.ts';

/**
 * What the stage reports of itself (`GetState`): the moment of the Score, its beat and Act, whether it plays and at
 * what rate, what has control of it, and the View shown.
 */
export const StageState = Schema.Struct({
  act: ActIndex,
  beat: NonNegative,
  controlSource: ControlSource,
  isPlaying: Schema.Boolean,
  rate: NonNegative,
  seconds: ShowSeconds,
  view: StageView,
});

/**
 * What the stage reports of itself.
 */
export type StageState = typeof StageState.Type;
