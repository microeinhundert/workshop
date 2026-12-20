import { Schema } from 'effect';

import { Degrees, PitchDegrees, ViewZoom } from '#src/shared/model/desk-measures.ts';
import { ControlSource } from '#src/shared/model/programmer-channel.ts';
import { ActIndex, Beat, Rate, ShowSeconds, Tempo } from '#src/shared/model/show-measures.ts';
import { StageView } from '#src/shared/model/stage-view.ts';

/**
 * What the stage reports of itself (`state`, and each push of `stateChanges`): the transport's moment, whether it plays
 * and at what rate; the tempo, beat and Act the Looks stand on; the View with its added turn, tilt and zoom; and where
 * the values come from, overall and per channel.
 */
export const StageState = Schema.Struct({
  act: ActIndex,
  beat: Beat,
  controlSource: ControlSource,
  fixturesSource: ControlSource,
  isPlaying: Schema.Boolean,
  lasersSource: ControlSource,
  pitch: PitchDegrees,
  rate: Rate,
  seconds: ShowSeconds,
  showSource: ControlSource,
  tempo: Tempo,
  trussesSource: ControlSource,
  view: StageView,
  yaw: Degrees,
  zoom: ViewZoom,
});

/**
 * What the stage reports of itself.
 */
export type StageState = typeof StageState.Type;
