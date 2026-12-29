import { printedReferenceLayer } from '@microeinhundert/docs/testing';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Context, Effect, FileSystem, Path, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import type { StageFile } from '#tests/helpers/example-tabs.ts';

/**
 * The stage's printer of what its command lines send and print, relative to its workspace.
 */
const PRINTER = 'tooling/reference/print-requests.ts';

/**
 * What one command line sent to a stand-in for the running stage that answers as the
 * recorded one did: the bodies of its requests, the question for the version and the read of
 * the state included, its exit code, and what it printed on standard output and standard error.
 */
const SentRequests = Schema.Struct({
  args: Schema.Array(Schema.String),
  bodies: Schema.Array(Schema.Json),
  errors: Schema.String,
  exitCode: Schema.Int,
  output: Schema.String,
});

/**
 * What one command line sent.
 */
export type SentRequests = typeof SentRequests.Type;

/**
 * Reads what the printer prints: what each command line sent, in the order they were given.
 */
const decodeSent = Schema.decodeEffect(Schema.fromJsonString(Schema.Array(SentRequests)));

/**
 * Writes the command lines as the printer's one argument.
 */
const encodeCommandLines = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.Array(Schema.String))));

/**
 * Runs the stage's printer on the command lines, in a temporary folder that holds the files they name as the stage's
 * folder would, and gives what each sent; a run that fails quotes its standard error.
 */
const sentByCommandLines = Effect.fn('sentByCommandLines')(function* (commandLines: readonly (readonly string[])[], files: readonly StageFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stage = yield* referenceGeneration.folder;

  const folder = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'perihelion-shell-examples-',
  });

  yield* Effect.forEach(
    files,
    ({ name, text }) => {
      return fileSystem.writeFileString(path.join(folder, name), text);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const argument = yield* encodeCommandLines(commandLines);

  const run = yield* runProcess(
    ChildProcess.make('node', [path.join(stage, PRINTER), argument], {
      cwd: folder,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* Effect.die(`node ${PRINTER} ended with exit code ${run.exitCode}: ${run.stderr}`);
  }

  return yield* decodeSent(run.stdout);
});

/**
 * Whether two command lines hold the same words in the same order.
 */
const isSameLine = Array.makeEquivalence(String.Equivalence);

/**
 * What the given command line sent, of what the printer gave for every command line of a suite.
 */
export const sentBy = (sent: readonly SentRequests[], commandLine: readonly string[]) => {
  return Array.findFirst(sent, ({ args }) => {
    return isSameLine(args, commandLine);
  });
};

/**
 * The command lines the guides show and the files they have the reader save in the stage's folder.
 */
export interface ShownCommandLines {
  readonly commandLines: readonly (readonly string[])[];
  readonly files: readonly StageFile[];
}

/**
 * What every command line the guides show sent.
 */
export interface ShellRequestsPort {
  readonly sent: readonly SentRequests[];
}

/**
 * What every command line the guides show sent, which a suite
 * reads from here instead of running the printer in every case.
 */
export class ShellRequests extends Context.Service<ShellRequests, ShellRequestsPort>()('@microeinhundert/perihelion-docs/tests/helpers/shell-requests/ShellRequests') {
  /**
   * Runs the printer once, when the suite starts, on the command lines and files the given effect reads off the guides.
   */
  static readonly layerFrom = <Failure, Requirements>(shown: Effect.Effect<ShownCommandLines, Failure, Requirements>) => {
    return printedReferenceLayer(
      ShellRequests,
      Effect.flatMap(shown, ({ commandLines, files }) => {
        return Effect.scoped(sentByCommandLines(commandLines, files)).pipe(
          Effect.map((sent) => {
            return ShellRequests.of({
              sent,
            });
          }),
        );
      }),
    );
  };
}
