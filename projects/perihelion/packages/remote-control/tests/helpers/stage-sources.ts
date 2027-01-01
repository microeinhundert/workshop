import { NodeServices } from '@effect/platform-node';
import { Array, Context, Effect, FileSystem, Layer, Path, String } from 'effect';

/**
 * A field of the client that takes one of the stage's `UENUM`s, and the header that declares it.
 */
export interface EnumField {
  readonly header: string;
  readonly name: string;
  readonly path: string;
}

/**
 * The stage's C++ module, from this file.
 */
const MODULE = ['..', '..', '..', '..', 'apps', 'stage', 'Source', 'Perihelion'];

/**
 * The header of the Desk's channels in the stage's C++ module, as a refusal of the check names it.
 */
export const CHANNEL_HEADER = 'PerihelionChannel.h';

/**
 * The enum of the Desk's channels.
 */
export const CHANNEL_ENUM = 'EPerihelionChannel';

/**
 * The fields of the client that take one of the stage's `UENUM`s.
 */
export const ENUM_FIELDS: readonly EnumField[] = [
  { header: 'PerihelionFixtureGroup.h', name: 'EPerihelionFixtureGroup', path: 'SetFixtures.Command.Fixtures[].Group' },
  { header: 'PerihelionSelectionOrder.h', name: 'EPerihelionSelectionOrder', path: 'SetFixtures.Command.Fixtures[].Selection.Order' },
  { header: 'PerihelionShutterMode.h', name: 'EPerihelionShutterMode', path: 'SetFixtures.Command.Fixtures[].Parameters.ShutterMode' },
  { header: 'PerihelionPrism.h', name: 'EPerihelionPrism', path: 'SetFixtures.Command.Fixtures[].Parameters.Prism' },
  { header: 'PerihelionLaserBank.h', name: 'EPerihelionLaserBank', path: 'SetLasers.Command.Lasers[].Bank' },
  { header: 'PerihelionLaserPattern.h', name: 'EPerihelionLaserPattern', path: 'SetLasers.Command.Lasers[].Parameters.Pattern' },
  { header: 'PerihelionSelectionOrder.h', name: 'EPerihelionSelectionOrder', path: 'SetLasers.Command.Lasers[].Selection.Order' },
  { header: 'PerihelionStrobeMode.h', name: 'EPerihelionStrobeMode', path: 'SetStrobes.Command.Strobes[].Parameters.Mode' },
  { header: 'PerihelionPixelLineSource.h', name: 'EPerihelionPixelLineSource', path: 'SetPixelLines.Command.Lines[].Parameters.Source' },
  { header: 'PerihelionScreenSurfaces.h', name: 'EPerihelionScreenSurfaces', path: 'SetScreens.Command.Uses[].Surfaces' },
  { header: 'PerihelionSelectionOrder.h', name: 'EPerihelionSelectionOrder', path: 'SetScreens.Command.Uses[].Selection.Order' },
  { header: 'PerihelionScreenFrame.h', name: 'EPerihelionScreenFrame', path: 'SetScreens.Command.Uses[].Frame' },
  { header: 'PerihelionScreenFit.h', name: 'EPerihelionScreenFit', path: 'SetScreens.Command.Uses[].Fit' },
  { header: 'PerihelionScreenCrossingKind.h', name: 'EPerihelionScreenCrossingKind', path: 'SetScreens.Command.Uses[].Crossing.Kind' },
  { header: 'PerihelionScreenCrossingStart.h', name: 'EPerihelionScreenCrossingStart', path: 'SetScreens.Command.Uses[].Crossing.Start' },
  { header: 'PerihelionScreenGenerator.h', name: 'EPerihelionScreenGenerator', path: 'SetScreens.Command.Uses[].Layers[].Generator' },
  { header: 'PerihelionScreenDirection.h', name: 'EPerihelionScreenDirection', path: 'SetScreens.Command.Uses[].Layers[].Direction' },
  { header: 'PerihelionScreenCurve.h', name: 'EPerihelionScreenCurve', path: 'SetScreens.Command.Uses[].Layers[].Curve' },
  { header: 'PerihelionScreenBlend.h', name: 'EPerihelionScreenBlend', path: 'SetScreens.Command.Uses[].Layers[].Blend' },
  { header: 'PerihelionScreenDrawingPaint.h', name: 'EPerihelionScreenDrawingPaint', path: 'SetScreens.Command.Uses[].Layers[].Paint' },
  { header: 'PerihelionScreenDrawOrder.h', name: 'EPerihelionScreenDrawOrder', path: 'SetScreens.Command.Uses[].Layers[].DrawOrder' },
  { header: 'PerihelionScreenReveal.h', name: 'EPerihelionScreenReveal', path: 'SetScreens.Command.Uses[].Layers[].RevealKind' },
  { header: 'PerihelionScreenEffectKind.h', name: 'EPerihelionScreenEffectKind', path: 'SetScreens.Command.Uses[].Layers[].Effects[].Kind' },
  { header: 'PerihelionScreenDrawOrder.h', name: 'EPerihelionScreenDrawOrder', path: 'SetScreens.Command.Uses[].Layers[].Mask.DrawOrder' },
  { header: 'PerihelionScreenReveal.h', name: 'EPerihelionScreenReveal', path: 'SetScreens.Command.Uses[].Layers[].Mask.RevealKind' },
  { header: 'Views.h', name: 'EPerihelionView', path: 'SetView.Command.View' },
  {
    header: CHANNEL_HEADER,
    name: CHANNEL_ENUM,
    path: 'Release.Command.Channels[]',
  },
];

/**
 * Reads a file of the stage's C++ module by its path in the module.
 */
const readModule = Effect.fn('readModule')(function* (...file: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, ...MODULE, ...file));
});

/**
 * The path of the stage's Remote Control guard in the stage's C++ module, as a refusal of the check names it.
 */
export const GUARD_FILE = 'Private/Stage/RemoteControlGuard.cpp';

/**
 * The text of the stage's Remote Control guard, which writes the body of every refusal (`BodyOf`).
 */
export const guardSource = readModule(GUARD_FILE);

/**
 * The path of the push of the stage's state in the stage's C++ module, as a refusal of the check names it.
 */
export const STATE_PUSH_FILE = 'Private/Stage/StatePush.cpp';

/**
 * The text of the push of the stage's state.
 */
export const statePushSource = readModule(STATE_PUSH_FILE);

/**
 * The text of the list of ids of a drawing's elements by which the stage's own Spec tells which the state names.
 */
export const elementIdsSource = readModule('Private', 'Tests', 'ElementIds.json');

/**
 * The text of the header of the Desk's channels.
 */
export const channelSource = readModule('Public', CHANNEL_HEADER);

/**
 * The headers of the stage actor and of its commands' structs, `Public/Perihelion*.h`, as one text.
 */
const commandStructs = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(path.join(import.meta.dirname, ...MODULE, 'Public'));

  const texts = yield* Effect.forEach(
    Array.filter(files, (file) => {
      return String.startsWith(file, 'Perihelion') && String.endsWith(file, '.h');
    }),
    (file) => {
      return readModule('Public', file);
    },
    {
      concurrency: 1,
    },
  );

  return Array.join(texts, '\n');
});

/**
 * The headers of the enums, in the order of `ENUM_FIELDS`.
 */
const enumHeaders = Effect.forEach(
  ENUM_FIELDS,
  ({ header }) => {
    return readModule('Public', header);
  },
  {
    concurrency: 1,
  },
);

/**
 * The headers of how much the Desk holds and the lists of a command take.
 */
const LIMIT_HEADERS = {
  colourPresets: readModule('Private', 'Stage', 'ColorPresets.h'),
  names: readModule('Private', 'Stage', 'Names.h'),
  screenDrawings: readModule('Private', 'Stage', 'ScreenDrawings.h'),
  screenLimits: readModule('Private', 'Stage', 'ScreenLimits.h'),
  screenPresets: readModule('Private', 'Stage', 'ScreenPresets.h'),
  spreadLimits: readModule('Private', 'Stage', 'SpreadLimits.h'),
  svgLimits: readModule('Private', 'Svg', 'SvgLimits.h'),
};

/**
 * The guard's ranges with the headers whose constants they name, the headers of
 * the commands' structs, and the tables of the screens' generators and effects.
 */
const sourceTexts = Effect.all(
  {
    ...LIMIT_HEADERS,
    backdrop: readModule('Public', 'Backdrop.h'),
    commandRanges: readModule('Private', 'Stage', 'CommandRanges.cpp'),
    commandStructs,
    flash: readModule('Public', 'Flash.h'),
    laserBeams: readModule('Public', 'LaserBeams.h'),
    laserPersonality: readModule('Public', 'LaserPersonality.h'),
    opening: readModule('Private', 'Score', 'Opening.h'),
    personality: readModule('Public', 'FixturePersonality.h'),
    score: readModule('Public', 'Score.h'),
    scoreLimits: readModule('Private', 'Score', 'ScoreLimits.h'),
    screenContent: readModule('Public', 'ScreenContent.h'),
    screenDefaults: readModule('Private', 'Stage', 'ScreenDefaults.cpp'),
    screenDrawingLook: readModule('Public', 'ScreenDrawingLook.h'),
    screenEffects: readModule('Private', 'Stage', 'ScreenEffects.cpp'),
    screenPanels: readModule('Private', 'Screens', 'ScreenPanels.h'),
    showFrame: readModule('Public', 'ShowFrame.h'),
    showLimits: readModule('Private', 'Score', 'ShowLimits.h'),
    stageActor: readModule('Public', 'PerihelionStage.h'),
    wallNames: readModule('Private', 'Screens', 'WallNames.h'),
  },
  {
    concurrency: 1,
  },
);

/**
 * The stage's C++ as the tests hold the client to it, read once for the suite that provides {@link layer}, since it is
 * more than a hundred files: the {@link sourceTexts}, and the headers of the enums, in the order of `ENUM_FIELDS`.
 */
export class StageCpp extends Context.Service<StageCpp>()('@microeinhundert/perihelion-remote-control/tests/helpers/stage-sources/StageCpp', {
  make: Effect.gen(function* () {
    return {
      headers: yield* enumHeaders,
      sources: yield* sourceTexts,
    };
  }),
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);

  static readonly layer = this.layerNoDeps.pipe(Layer.provide(NodeServices.layer));
}
