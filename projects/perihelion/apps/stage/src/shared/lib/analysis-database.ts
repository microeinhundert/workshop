import { Array, Duration, Effect, FileSystem, Path, Schema, String } from 'effect';

import { runEngineWithin } from '#src/shared/api/engine-process.ts';
import { analysedArguments, type AnalysedCommand, AnalysisDatabase, commandWords, type CompileCommand, CompileDatabase, isProjectSource } from '#src/shared/model/compile-database.ts';
import { compileDatabaseRun } from '#src/shared/model/engine-runs.ts';
import { AnalysisDatabaseUnwritable, CompileDatabaseUnreadable } from '#src/shared/model/lint-failures.ts';
import type { StageLayout } from '#src/shared/model/stage-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * The name of a compile database, as the build tool writes it and clang-tidy reads it.
 */
const DATABASE_FILE = 'compile_commands.json';

/**
 * The folder, in the lint folder, of the compile database clang-tidy reads: the build tool's commands with their
 * response files spelled out and the flags the analysis cannot take dropped.
 */
const ANALYSIS_FOLDER = 'Analysis';

/**
 * How long the build tool may take to write the compile database before it is stopped: it takes about a minute, but
 * with `-WaitMutex` it first waits for another build tool of the machine to finish, such as a full build.
 */
export const COMPILE_DATABASE_DEADLINE = Duration.minutes(30);

/**
 * The prefix of a word that names a response file, whose words stand in its place.
 */
const RESPONSE_FILE_PREFIX = '@';

/**
 * The analysis's own compile database, and the source file of each of its translation units.
 */
export interface AnalysisUnits {
  readonly database: string;
  readonly files: readonly string[];
}

/**
 * Reads the build tool's compile database.
 */
const decodeCompileDatabase = Schema.decodeEffect(CompileDatabase);

/**
 * Writes the analysis's compile database.
 */
const encodeAnalysisDatabase = Schema.encodeEffect(AnalysisDatabase);

/**
 * The words of the response file a word names, relative to the command's folder.
 */
const responseFileWords = Effect.fnUntraced(function* (word: string, directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.resolve(directory, String.slice(word, RESPONSE_FILE_PREFIX.length));

  const text = yield* Effect.mapError(fileSystem.readFileString(file), (cause) => {
    return CompileDatabaseUnreadable.make({
      message: `The response file ${file}, which the compile database names, cannot be read: ${cause.message}`,
    });
  });

  return commandWords(text);
});

/**
 * The words of a command, every response file it names (`@"<file>"`) spelled out in its place, and those its response
 * files name in turn.
 */
const spelledWords = (words: readonly string[], directory: string): Effect.Effect<readonly string[], CompileDatabaseUnreadable, FileSystem.FileSystem | Path.Path> => {
  return Effect.map(
    Effect.forEach(
      words,
      (word) => {
        if (!String.startsWith(word, RESPONSE_FILE_PREFIX)) {
          return Effect.succeed([word]);
        }

        return Effect.flatMap(responseFileWords(word, directory), (named) => {
          return spelledWords(named, directory);
        });
      },
      {
        concurrency: 1,
      },
    ),
    Array.flatten,
  );
};

/**
 * A translation unit of the build tool's compile database as clang-tidy analyses it: the compiler, then the arguments
 * that decide the parse.
 */
const analysedCommand = Effect.fnUntraced(function* ({ command, directory, file }: CompileCommand) {
  const words = yield* spelledWords(commandWords(command), directory);

  const analysed: AnalysedCommand = {
    arguments: Array.appendAll(Array.take(words, 1), analysedArguments(Array.drop(words, 1))),
    directory,
    file,
  };

  return analysed;
});

/**
 * The project's own translation units of the compile database the build tool wrote. Fails with
 * `CompileDatabaseUnreadable` where it cannot be read or holds none.
 */
const projectCommands = Effect.fnUntraced(function* (stage: StageLayout) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(stage.lintDatabase, DATABASE_FILE);

  /**
   * The failure of a compile database that cannot be read, naming why.
   */
  const unreadable = (cause: { readonly message: string }) => {
    return CompileDatabaseUnreadable.make({
      message: `The compile database ${file} cannot be read: ${cause.message}`,
    });
  };

  const text = yield* Effect.mapError(fileSystem.readFileString(file), unreadable);
  const commands = yield* Effect.mapError(decodeCompileDatabase(text), unreadable);

  const own = Array.filter(commands, ({ file: source }) => {
    return isProjectSource(stage.root)(source);
  });

  if (!Array.isReadonlyArrayNonEmpty(own)) {
    return yield* CompileDatabaseUnreadable.make({
      message: `The compile database ${file} holds no translation unit below ${stage.root}/Source: the build tool wrote it for another project.`,
    });
  }

  return own;
});

/**
 * The failure of the analysis's compile database that cannot be written into its folder, naming why.
 */
const unwritable = (database: string) => {
  return (cause: { readonly message: string }) => {
    return AnalysisDatabaseUnwritable.make({
      message: `The analysis's compile database cannot be written into ${database}: ${cause.message}`,
    });
  };
};

/**
 * Makes the folder of the analysis's compile database, and the build tool's folder above it, which the build tool
 * makes none of.
 */
const makeAnalysisFolder = Effect.fnUntraced(function* (database: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .makeDirectory(database, {
      recursive: true,
    })
    .pipe(Effect.mapError(unwritable(database)));
});

/**
 * Writes the analysis's compile database into its folder.
 */
const writeAnalysisDatabase = Effect.fnUntraced(function* (database: string, analysed: readonly AnalysedCommand[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.mapError(encodeAnalysisDatabase(analysed), unwritable(database));

  yield* Effect.mapError(fileSystem.writeFileString(path.join(database, DATABASE_FILE), text), unwritable(database));
});

/**
 * Has the build tool write the compile database of the editor target, within {@link COMPILE_DATABASE_DEADLINE}, into a
 * folder made first, then writes the analysis's own beside it from the project's translation units: what clang-tidy
 * reads.
 */
export const analysisUnits = Effect.fn('analysisUnits')(function* (engine: UnrealEngine, stage: StageLayout) {
  const path = yield* Path.Path;
  const database = path.join(stage.lintDatabase, ANALYSIS_FOLDER);

  yield* makeAnalysisFolder(database);
  yield* runEngineWithin(compileDatabaseRun(engine, stage), COMPILE_DATABASE_DEADLINE);

  const commands = yield* projectCommands(stage);

  const analysed = yield* Effect.forEach(commands, analysedCommand, {
    concurrency: 1,
  });

  yield* writeAnalysisDatabase(database, analysed);

  const units: AnalysisUnits = {
    database,
    files: Array.map(analysed, ({ file }) => {
      return file;
    }),
  };

  return units;
});
