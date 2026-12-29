// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Option } from 'effect';

import { WirePixelLines } from '#src/shared/api/pixel-lines-wire.ts';
import { WireFixtures, WireLasers, WireTrusses } from '#src/shared/api/programmer-wire.ts';
import { WireScreenDrawingRemoval, WireScreenDrawings } from '#src/shared/api/screen-drawings-wire.ts';
import { WireScreenPresetRemoval, WireScreenPresets, WireScreens } from '#src/shared/api/screens-wire.ts';
import { WireShow } from '#src/shared/api/show-wire.ts';
import type { StageRemote } from '#src/shared/api/stage-remote.ts';
import { WireStageState } from '#src/shared/api/stage-state-wire.ts';
import { WireColourPresetRemoval, WireColourPresets, WireFlashes, WireNextAct, WireRelease, WireStageAnswer, WireStageApi, WireTransport, WireViewCommand } from '#src/shared/api/stage-wire.ts';
import { WireStrobes } from '#src/shared/api/strobes-wire.ts';
import { ColourPresetRemoval, ColourPresetsCommand } from '#src/shared/model/colour-preset.ts';
import { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import { FlashesCommand } from '#src/shared/model/flashes-command.ts';
import { LasersCommand } from '#src/shared/model/lasers-command.ts';
import { PixelLinesCommand } from '#src/shared/model/pixel-lines-command.ts';
import { ReleaseCommand } from '#src/shared/model/programmer-channel.ts';
import { ScreenDrawingRemoval, ScreenDrawingsCommand } from '#src/shared/model/screen-drawing.ts';
import { ScreenPresetRemoval, ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
import { ShowParameters } from '#src/shared/model/show-parameters.ts';
import { StageAnswer } from '#src/shared/model/stage-answer.ts';
import { StageApi } from '#src/shared/model/stage-api.ts';
import type { StageStruct } from '#src/shared/model/stage-fields.ts';
import type { StageFunction } from '#src/shared/model/stage-object.ts';
import { StageState } from '#src/shared/model/stage-state.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';
import { StrobesCommand } from '#src/shared/model/strobes-command.ts';
import { TrussesCommand } from '#src/shared/model/trusses-command.ts';
import { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * A function of the stage actor as its reference tells it.
 */
export interface StageFunctionReference {
  /**
   * What it answers with as `ReturnValue`, none where it answers with the command it read.
   */
  readonly answers: Option.Option<StageStruct>;
  /**
   * What it does, as a sentence.
   */
  readonly description: string;
  /**
   * Whether a command answers with its `ReturnValue` alone,
   * without the command it read, as one that carries files does.
   */
  readonly isAnswerAlone?: boolean;
  /**
   * Its name on the stage actor, which a request calls it by.
   */
  readonly name: StageFunction;
  /**
   * The operation of `StageRemote` that calls it.
   */
  readonly operation: keyof StageRemote['Service'];
  /**
   * What it takes as `Command`, none where it takes no parameter.
   */
  readonly takes: Option.Option<StageStruct>;
}

/**
 * What a command that programs lights which can flash the room answers with.
 */
const LIGHTS_ANSWER: StageFunctionReference['answers'] = Option.some({
  client: StageAnswer,
  wire: WireStageAnswer,
});

/**
 * Every function of the stage actor Remote Control calls, the commands first, in the order a reader meets them.
 */
export const STAGE_FUNCTIONS: readonly StageFunctionReference[] = [
  {
    answers: Option.none(),
    description: 'Moves the transport to a moment of the Score, and sets whether the Show plays on from there and how fast.',
    name: 'SetTransport',
    operation: 'setTransport',
    takes: Option.some({
      client: StageTransport,
      wire: WireTransport,
    }),
  },
  {
    answers: Option.none(),
    description: 'Jumps the transport 1.25 seconds into the next Act, from the last Act to the first, playing or held as before.',
    name: 'NextAct',
    operation: 'nextAct',
    takes: Option.some({
      client: WireNextAct,
      wire: WireNextAct,
    }),
  },
  {
    answers: Option.none(),
    description: 'Shows the Stage from one of its Views, turned, tilted and zoomed. Playback never changes the View.',
    name: 'SetView',
    operation: 'setView',
    takes: Option.some({
      client: ViewCommand,
      wire: WireViewCommand,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Programs what the whole Stage follows: the clock the Looks read, the palette, the Cue, the screens, the effects and the baffles.',
    name: 'SetShow',
    operation: 'setShow',
    takes: Option.some({
      client: ShowParameters,
      wire: WireShow,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Programs the channels of moving heads: one head, one group, or several entries at once.',
    name: 'SetFixtures',
    operation: 'setFixtures',
    takes: Option.some({
      client: FixturesCommand,
      wire: WireFixtures,
    }),
  },
  {
    answers: Option.none(),
    description: 'Programs where the Rails and the Flown battens hang. The Fixtures a truss carries move with it.',
    name: 'SetTrusses',
    operation: 'setTrusses',
    takes: Option.some({
      client: TrussesCommand,
      wire: WireTrusses,
    }),
  },
  {
    answers: Option.none(),
    description: 'Programs what the laser projectors draw: one projector, a bank or a gap column.',
    name: 'SetLasers',
    operation: 'setLasers',
    takes: Option.some({
      client: LasersCommand,
      wire: WireLasers,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Programs the strobes under the roof: the whole field, a row, a column or one strobe.',
    name: 'SetStrobes',
    operation: 'setStrobes',
    takes: Option.some({
      client: StrobesCommand,
      wire: WireStrobes,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Programs the pixel lines under the roof: all of them or one, whole or a stretch.',
    name: 'SetPixelLines',
    operation: 'setPixelLines',
    takes: Option.some({
      client: PixelLinesCommand,
      wire: WirePixelLines,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Stores colours under names. A colour of any command may follow one by its name, and changes with it.',
    name: 'SetColorPresets',
    operation: 'setColourPresets',
    takes: Option.some({
      client: ColourPresetsCommand,
      wire: WireColourPresets,
    }),
  },
  {
    answers: Option.none(),
    description: 'Removes stored colours by their names. What followed one keeps the colour it had last.',
    name: 'RemoveColorPresets',
    operation: 'removeColourPresets',
    takes: Option.some({
      client: ColourPresetRemoval,
      wire: WireColourPresetRemoval,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Shows pictures on the LED panels: each a screen preset or up to four layers, on some of the panels or on all of them.',
    name: 'SetScreens',
    operation: 'setScreens',
    takes: Option.some({
      client: ScreensCommand,
      wire: WireScreens,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Stores pictures for the LED panels under names. What shows one changes with it.',
    name: 'SetScreenPresets',
    operation: 'setScreenPresets',
    takes: Option.some({
      client: ScreenPresetsCommand,
      wire: WireScreenPresets,
    }),
  },
  {
    answers: Option.none(),
    description: 'Removes stored pictures by their names. What showed one keeps the layers it had last.',
    name: 'RemoveScreenPresets',
    operation: 'removeScreenPresets',
    takes: Option.some({
      client: ScreenPresetRemoval,
      wire: WireScreenPresetRemoval,
    }),
  },
  {
    answers: LIGHTS_ANSWER,
    description: 'Stores SVG drawings for the LED panels under names, and answers once they are stored. What shows one changes with it.',
    isAnswerAlone: true,
    name: 'SetScreenDrawings',
    operation: 'setScreenDrawings',
    takes: Option.some({
      client: ScreenDrawingsCommand,
      wire: WireScreenDrawings,
    }),
  },
  {
    answers: Option.none(),
    description: 'Removes stored drawings by their names. What shows one goes on showing it.',
    name: 'RemoveScreenDrawings',
    operation: 'removeScreenDrawings',
    takes: Option.some({
      client: ScreenDrawingRemoval,
      wire: WireScreenDrawingRemoval,
    }),
  },
  {
    answers: Option.none(),
    description: 'Softens the flashes for a viewer who asks for it, and says whether the viewer has been warned of them.',
    name: 'SetFlashes',
    operation: 'setFlashes',
    takes: Option.some({
      client: FlashesCommand,
      wire: WireFlashes,
    }),
  },
  {
    answers: Option.none(),
    description: 'Clears every value the Programmer holds on the channels named, so Playback plays them again.',
    name: 'Release',
    operation: 'release',
    takes: Option.some({
      client: ReleaseCommand,
      wire: WireRelease,
    }),
  },
  {
    answers: Option.some({
      client: StageState,
      wire: WireStageState,
    }),
    description: 'Reads where the Show stands, the View, where each channel’s values come from, and how the Stage has the flashes.',
    name: 'GetState',
    operation: 'state',
    takes: Option.none(),
  },
  {
    answers: Option.some({
      client: StageApi,
      wire: WireStageApi,
    }),
    description: 'Reads the API version the Stage speaks and its own WebSocket messages.',
    name: 'GetApi',
    operation: 'api',
    takes: Option.none(),
  },
];
