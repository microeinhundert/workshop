import { Array, Cause, Effect, Option, Tuple } from 'effect';
import { Command } from 'effect/cli';

import { benchCommand } from '#src/app/cli/bench-command.ts';
import { buildCommand } from '#src/app/cli/build-command.ts';
import { captureCommand } from '#src/app/cli/capture-command.ts';
import { commentsCommand } from '#src/app/cli/comments-command.ts';
import { compareCommand } from '#src/app/cli/compare-command.ts';
import { editorCommand } from '#src/app/cli/editor-command.ts';
import { examplesCommand } from '#src/app/cli/examples-command.ts';
import { filmCommand } from '#src/app/cli/film-command.ts';
import { formatCommand } from '#src/app/cli/format-command.ts';
import { gameCommand } from '#src/app/cli/game-command.ts';
import { generateCommand } from '#src/app/cli/generate-command.ts';
import { globalShadersCommand } from '#src/app/cli/global-shaders-command.ts';
import { lintCommand } from '#src/app/cli/lint-command.ts';
import { mcpCommand } from '#src/app/cli/mcp-command.ts';
import { profileCommand } from '#src/app/cli/profile-command.ts';
import { sentryCommand } from '#src/app/cli/sentry-command.ts';
import { shadersCommand } from '#src/app/cli/shaders-command.ts';
import { syncCommand } from '#src/app/cli/sync-command.ts';
import { testCommand } from '#src/app/cli/test-command.ts';

/**
 * `stage` without a subcommand yet.
 */
const root = Command.make('stage').pipe(Command.withDescription('Build, generate, test, open, run, capture and drive the Perihelion stage with Unreal Engine 5.9, compare and film its captures, and lay out and lint its C++, its shaders and its comments'));

/**
 * The subcommands that drive no running stage, the fetching of Sentry's plugin, one per engine task, the example
 * Scores, the bench, the profiles, the comparisons, the films, the sync of light and sound, the formatter, the checks
 * of comments and shaders and the C++ lint: every one but `sitting` and `remote`. None loads the Remote Control client,
 * only its terms (`./stage-terms`), so a client that does not load, as in the middle of an edit, stops none of them.
 */
const LOCAL_COMMANDS = Tuple.make(
  sentryCommand,
  buildCommand,
  globalShadersCommand,
  generateCommand,
  testCommand,
  editorCommand,
  mcpCommand,
  examplesCommand,
  gameCommand,
  captureCommand,
  benchCommand,
  compareCommand,
  filmCommand,
  syncCommand,
  profileCommand,
  formatCommand,
  commentsCommand,
  shadersCommand,
  lintCommand,
);

/**
 * `stage` with every subcommand but `sitting` and `remote`.
 */
export const stageCommand = root.pipe(Command.withSubcommands(LOCAL_COMMANDS));

/**
 * `stage` with every subcommand: it loads the Remote Control client for `sitting` and `remote`.
 * A client that does not load is a defect, reported with the module that failed.
 */
export const wholeStageCommand = Effect.tryPromise({
  catch: Cause.die,
  try: () => {
    return Promise.all([import('#src/app/cli/remote-command.ts'), import('#src/app/cli/sitting-command.ts')]);
  },
}).pipe(
  Effect.catch(Effect.failCause),
  Effect.map(([{ remoteCommand }, { sittingCommand }]) => {
    return root.pipe(Command.withSubcommands([...LOCAL_COMMANDS, sittingCommand, remoteCommand]));
  }),
);

/**
 * Whether the arguments begin with the name of a subcommand that needs no client.
 */
export const needsNoClient = (args: readonly string[]) => {
  return Option.exists(Array.head(args), (first) => {
    return Array.some(LOCAL_COMMANDS, ({ name }) => {
      return name === first;
    });
  });
};
