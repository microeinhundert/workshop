// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { ColourPreset } from '#src/shared/model/colour-preset.ts';
import { Degrees } from '#src/shared/model/desk-measures.ts';
import { FlashForecast } from '#src/shared/model/flash-forecast.ts';
import { atLeast } from '#src/shared/model/measure-range.ts';
import { ControlSource } from '#src/shared/model/programmer-channel.ts';
import { StoredDrawing } from '#src/shared/model/screen-drawing.ts';
import { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import { ScreenUseState } from '#src/shared/model/screen-use-state.ts';
import { ActIndex, Beat, Rate, ScoreSeconds, Seconds, ShowSeconds, Tempo } from '#src/shared/model/show-measures.ts';
import { OpeningSeconds, ShowPhase } from '#src/shared/model/show-start.ts';
import { ShowState } from '#src/shared/model/show-state.ts';
import { StageView } from '#src/shared/model/stage-view.ts';
import { TrackState } from '#src/shared/model/track-state.ts';
import { PitchDegrees, ViewZoom } from '#src/shared/model/view-command.ts';

/**
 * A number of flashes of the room, 0 or more.
 */
export const FlashCount = Schema.Int.check(atLeast(0)).pipe(Schema.brand('FlashCount'));

/**
 * A number of the rig's moving heads, 0 or more.
 */
export const HeadCount = Schema.Int.check(atLeast(0)).pipe(Schema.brand('HeadCount'));

/**
 * What the stage reports of itself (`state`, and each push of `stateChanges`): whether the Show plays, its
 * Opening, and how long that still does, or nothing; the transport's moment in the Track and in the whole Show,
 * whether it plays, at what rate and how long; the Tracks the Show plays to and the one that plays; the tempo,
 * beat and Act the Looks stand on; the View with its added turn, tilt and zoom; where the values come from,
 * overall and per channel; the colour and screen presets and the drawings; what is programmed on the LED panels
 * and whether their light is held back; how many heads go without the image they were asked for; the limit on
 * flicker, how many flashes it has left out, whether it will leave out more and how many it leaves out of the
 * Score; and what the viewer chose about the flashes, with whether the viewer has been warned of them.
 */
export const StageState = Schema.Struct({
  act: ActIndex.annotate({
    description: 'The Act that plays: the programmed clock’s where one is programmed, otherwise the transport’s.',
  }),
  areFlashesSoftened: Schema.Boolean.annotate({
    description: 'Whether the viewer chose softened flashes, which the Stage keeps from one session to the next.',
  }),
  areScreensHeldBack: Schema.Boolean.annotate({
    description: 'Whether the Stage holds back the light of the LED panels: a picture brighter than they are rated for, or a flash that would be one too many.',
  }),
  beat: Beat.annotate({
    description: 'The beat the Looks stand on: the programmed clock’s where one is programmed, otherwise the transport’s.',
  }),
  colorPresets: Schema.Array(ColourPreset).annotate({
    description: 'Every preset a colour may follow: the palette’s `Key` and `Accent` as they stand, then the stored ones in the order they were first stored.',
  }),
  controlSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value on any channel.',
  }),
  fixturesSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any Fixture.',
  }),
  flashesHeldBack: FlashCount.annotate({
    description: 'How many flashes the limit on flicker has left out since the Stage started, those of one moment together as one.',
  }),
  flashesLeftOut: FlashCount.annotate({
    description: 'How many flashes the limit on flicker leaves out of the Score that plays, from its start to its end, those of one moment together as one. 0 while the Stage is looking. `GetFlashesLeftOut` names their Clips and beats.',
  }),
  flashForecast: FlashForecast.annotate({
    description: 'Whether the limit on flicker leaves out a flash of the whole room in the five seconds after the last command that can change its light, as if nothing else came.',
  }),
  headsWithoutImage: HeadCount.annotate({
    description: 'How many lit heads stood as plain discs in the last frame, because the rig was asked for more than 64 different images at once. A command shows in it one frame later.',
  }),
  isFlashWarningGiven: Schema.Boolean.annotate({
    description: 'Whether the viewer has been warned of the flashes. Until then every flash is softened, whatever the viewer chose. A run with no viewer to warn, such as a capture, reports `true` from its start.',
  }),
  isLookingOverScore: Schema.Boolean.annotate({
    description: 'Whether the Stage is still loading a Score, or looking it over for flashes the limit on flicker leaves out.',
  }),
  isPlaying: Schema.Boolean.annotate({
    description: 'Whether the transport plays.',
  }),
  lasersSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any laser projector.',
  }),
  lengthSeconds: Seconds.annotate({
    description: 'How long what plays lasts, seconds: the Track that plays, or the 90 seconds of the built-in Show without one.',
  }),
  mostFlashesASecond: FlashCount.annotate({
    description: 'The most flashes of the room the Stage plays in any second, whatever it is asked for. No command changes it.',
  }),
  mostFlashesInFiveSeconds: FlashCount.annotate({
    description: 'The most it plays in any five seconds: one on every beat at 128 BPM. No command changes it.',
  }),
  openingSecondsLeft: OpeningSeconds.annotate({
    description: 'How long the Opening still plays until the Show’s first beat, seconds. 0 in the Show and once it is over.',
  }),
  phase: ShowPhase.annotate({
    description: 'What the Stage plays: the Show, the Opening before it, nothing in a pause between two Tracks, or nothing once the Show has ended with its last Track.',
  }),
  pitch: PitchDegrees.annotate({
    description: 'The tilt added to the View, degrees.',
  }),
  pixelLinesSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any pixel line.',
  }),
  rate: Rate.annotate({
    description: 'How fast the transport plays, a multiple of real time.',
  }),
  screenDrawings: Schema.Array(StoredDrawing).annotate({
    description: 'Every drawing the Desk stored, in the order they were first stored.',
  }),
  screenPresets: Schema.Array(ScreenPreset).annotate({
    description: 'Every screen preset the Desk stored, in the order they were first stored.',
  }),
  screens: Schema.Array(ScreenUseState).annotate({
    description: 'What the Programmer holds on the LED panels, a later one over an earlier where they cover the same panel.',
  }),
  screensSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds what any LED panel shows.',
  }),
  seconds: ScoreSeconds.annotate({
    description: 'The transport’s moment, seconds from the start of the Track that plays, or of the built-in Show without one. 0 all through the Opening, and the Track’s length in the pause after it and once the Show is over.',
  }),
  show: ShowState.annotate({
    description: 'The Tracks the Show plays to, which of them plays and which comes next.',
  }),
  showLengthSeconds: ShowSeconds.annotate({
    description: 'How long the whole Show lasts, seconds: its Tracks and the pauses between them. The same as `lengthSeconds` where it has one Track or none.',
  }),
  showSeconds: ShowSeconds.annotate({
    description: 'The transport’s moment in the whole Show, seconds from the start of its first Track, pauses counted. The same as `seconds` where it has one Track or none.',
  }),
  showSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of the Show’s state.',
  }),
  strobesSource: ControlSource.annotate({
    description: '`Programmer` while the Programmer holds any value of any strobe.',
  }),
  tempo: Tempo.annotate({
    description: 'Beats per minute: the programmed clock’s where one is programmed, otherwise the Score’s 128 times the rate.',
  }),
  track: TrackState.annotate({
    description: 'The Track that plays, the one being fetched in its place and the one that could not be loaded.',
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
