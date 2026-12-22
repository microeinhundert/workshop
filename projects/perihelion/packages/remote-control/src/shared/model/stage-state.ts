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
  act: ActIndex.annotate({
    description: 'The Act that plays: the programmed clock’s where one is programmed, otherwise the transport’s.',
  }),
  beat: Beat.annotate({
    description: 'The beat the Looks stand on: the programmed clock’s where one is programmed, otherwise the transport’s.',
  }),
  controlSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value on any channel.',
  }),
  fixturesSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any Fixture.',
  }),
  isPlaying: Schema.Boolean.annotate({
    description: 'Whether the transport plays.',
  }),
  lasersSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any laser projector.',
  }),
  pitch: PitchDegrees.annotate({
    description: 'The tilt added to the View, degrees.',
  }),
  rate: Rate.annotate({
    description: 'How fast the transport plays, a multiple of real time.',
  }),
  seconds: ShowSeconds.annotate({
    description: 'The transport’s moment on the Score, seconds.',
  }),
  showSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of the Show’s state.',
  }),
  tempo: Tempo.annotate({
    description: 'Beats per minute: the programmed clock’s where one is programmed, otherwise the Score’s 128 times the rate.',
  }),
  trussesSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any Rail or Flown batten.',
  }),
  view: StageView.annotate({
    description: 'The View shown.',
  }),
  yaw: Degrees.annotate({
    description: 'The turn added to the View, degrees.',
  }),
  zoom: ViewZoom.annotate({
    description: 'The zoom of the View.',
  }),
});

/**
 * What the stage reports of itself.
 */
export type StageState = typeof StageState.Type;
