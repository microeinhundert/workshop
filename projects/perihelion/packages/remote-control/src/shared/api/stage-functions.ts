// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Option } from 'effect';

import { WireColourPresetRemoval, WireColourPresets } from '#src/shared/api/colour-wire.ts';
import { WireFixtures } from '#src/shared/api/fixtures-wire.ts';
import { WireFlashesLeftOut } from '#src/shared/api/flashes-left-out-wire.ts';
import { WireFlashes, WireStageAnswer } from '#src/shared/api/flashes-wire.ts';
import { WireLasers } from '#src/shared/api/lasers-wire.ts';
import { WirePixelLines } from '#src/shared/api/pixel-lines-wire.ts';
import { WireRelease } from '#src/shared/api/release-wire.ts';
import { WireScreenDrawingRemoval, WireScreenDrawings } from '#src/shared/api/screen-drawings-wire.ts';
import { WireScreenPresetRemoval, WireScreenPresets, WireScreens } from '#src/shared/api/screens-wire.ts';
import { WireShow } from '#src/shared/api/show-wire.ts';
import { WireStageApi } from '#src/shared/api/stage-api-wire.ts';
import type { StageFunctionReference } from '#src/shared/api/stage-function-reference.ts';
import { WireStageState } from '#src/shared/api/stage-state-wire.ts';
import { WireStrobes } from '#src/shared/api/strobes-wire.ts';
import { TRANSPORT_FUNCTIONS } from '#src/shared/api/transport-functions.ts';
import { WireTrusses } from '#src/shared/api/trusses-wire.ts';
import { ColourPresetRemoval, ColourPresetsCommand } from '#src/shared/model/colour-preset.ts';
import { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import { FlashesCommand } from '#src/shared/model/flashes-command.ts';
import { FlashesLeftOut } from '#src/shared/model/flashes-left-out.ts';
import { LasersCommand } from '#src/shared/model/lasers-command.ts';
import { PixelLinesCommand } from '#src/shared/model/pixel-lines-command.ts';
import { ReleaseCommand } from '#src/shared/model/programmer-channel.ts';
import { ScreenDrawingRemoval, ScreenDrawingsCommand } from '#src/shared/model/screen-drawing.ts';
import { ScreenPresetRemoval, ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
import { ShowParameters } from '#src/shared/model/show-parameters.ts';
import { StageAnswer } from '#src/shared/model/stage-answer.ts';
import { StageApi } from '#src/shared/model/stage-api.ts';
import { StageState } from '#src/shared/model/stage-state.ts';
import { StrobesCommand } from '#src/shared/model/strobes-command.ts';
import { TrussesCommand } from '#src/shared/model/trusses-command.ts';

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
  ...TRANSPORT_FUNCTIONS,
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
    answers: Option.some({
      client: StageAnswer,
      isAlone: true,
      wire: WireStageAnswer,
    }),
    description: 'Stores SVG drawings for the LED panels under names, and answers once they are stored. What shows one changes with it.',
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
      client: FlashesLeftOut,
      wire: WireFlashesLeftOut,
    }),
    description: 'Reads which flashes of the Score that plays the limit on flicker leaves out, by Clip and beat.',
    name: 'GetFlashesLeftOut',
    operation: 'flashesLeftOut',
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
