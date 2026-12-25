import { Array, Effect, FileSystem, Path, String } from 'effect';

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
 * The texts the check reads from the stage's C++ module: the guard's ranges with the headers whose constants they
 * name, the headers of the commands' structs, and those of the enums, in the order of `ENUM_FIELDS`.
 */
export const stageSources = Effect.gen(function* () {
  const sources = yield* Effect.all(
    {
      backdrop: readModule('Public', 'Backdrop.h'),
      commandRanges: readModule('Private', 'Stage', 'CommandRanges.cpp'),
      commandStructs,
      flash: readModule('Public', 'Flash.h'),
      laserBeams: readModule('Public', 'LaserBeams.h'),
      laserPersonality: readModule('Public', 'LaserPersonality.h'),
      personality: readModule('Public', 'FixturePersonality.h'),
      score: readModule('Public', 'Score.h'),
      showFrame: readModule('Public', 'ShowFrame.h'),
      stageActor: readModule('Public', 'PerihelionStage.h'),
    },
    {
      concurrency: 1,
    },
  );

  return {
    headers: yield* enumHeaders,
    sources,
  };
});
