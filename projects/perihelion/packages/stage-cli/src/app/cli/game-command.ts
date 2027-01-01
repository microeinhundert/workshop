import { Effect, Option, Record } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { folderFlag } from '#src/app/cli/schema-flag.ts';
import { runAttended } from '#src/features/engine-runs/api/engine-process.ts';
import { gameRun } from '#src/features/engine-runs/model/engine-runs.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { serveFolder } from '#src/features/served-folder/lib/served-folder.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * The flags of `game`.
 */
interface GameFlags {
  readonly folder: Option.Option<string>;
  readonly isSilent: boolean;
  readonly isWarned: boolean;
  readonly logsPictures: boolean;
  readonly resolution: Resolution;
}

/**
 * Runs the built stage as a game in a window of the resolution asked, and
 * serves it the Tracks and the Scores of a folder, where one is given, until it ends.
 */
const game = Effect.fn('game')(function* ({ folder, isSilent, isWarned, logsPictures, resolution }: GameFlags) {
  const { engine, stage } = yield* builtStage;
  const variables = yield* Effect.transposeOption(Option.map(folder, serveFolder));

  yield* runAttended(
    gameRun(engine, stage, {
      isSilent,
      isWarned,
      logsPictures,
      resolution,
      variables: Option.getOrElse(variables, Record.empty<string, string>),
    }),
  );
}, Effect.scoped);

/**
 * `game`: runs the stage as a game in a window, with the Remote Control servers up.
 */
export const gameCommand = Command.make(
  'game',
  {
    folder: folderFlag('serve').pipe(
      Flag.optional,
      Flag.withDescription('Serve the Tracks and Scores of this folder to the stage while it runs, and print their IDs: tracks/<name>/sound.wav with its music.json, and scores/<name>.json. A relative path starts at the folder of the stage'),
    ),
    isSilent: Flag.Boolean('silent').pipe(Flag.withDefault(false), Flag.withDescription('Render the sound without playing it: the light follows it all the same')),
    isWarned: Flag.Boolean('warned').pipe(Flag.withDefault(false), Flag.withDescription('Start the show without the flash warning, where whoever watches has been warned already; until the warning is answered the show waits')),
    logsPictures: Flag.Boolean('log-pictures').pipe(Flag.withDefault(false), Flag.withDescription("Write to the engine's log which moment each picture shows and when it was done, for sync pictures")),
    resolution: resolutionFlag,
  },
  game,
).pipe(Command.withDescription('Run the stage as a game in a window, with the Remote Control servers on 127.0.0.1 (HTTP 30010, WebSocket 30020)'));
