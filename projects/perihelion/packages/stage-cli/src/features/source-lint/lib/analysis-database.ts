import { Array, Effect, FileSystem, Option, Path, Schema, String } from 'effect';

import { runTool } from '#src/features/engine-runs/api/engine-process.ts';
import { compileDatabaseRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { keepingResponseFiles } from '#src/features/source-lint/api/build-files.ts';
import { analysedArguments, type AnalysedCommand, AnalysisDatabase, commandWords, type CompileCommand, CompileDatabase, dependencyFileOf, isProjectSource } from '#src/features/source-lint/model/compile-database.ts';
import { AnalysisDatabaseUnwritable, CompileDatabaseUnreadable } from '#src/features/source-lint/model/lint-failures.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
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
 * The prefix of a word that names a response file, whose words stand in its place.
 */
const RESPONSE_FILE_PREFIX = '@';

/**
 * A translation unit of the analysis: its source file, and the dependency file
 * a build writes as it compiles it, none where the build's command writes none.
 */
export interface AnalysisUnit {
  readonly dependencyFile: Option.Option<string>;
  readonly file: string;
}

/**
 * The analysis's own compile database, and its translation units.
 */
interface AnalysisUnits {
  readonly database: string;
  readonly units: readonly AnalysisUnit[];
}

/**
 * A translation unit of the build tool's compile database, read: as clang-tidy analyses it, and its dependency file.
 */
interface ReadCommand {
  readonly analysed: AnalysedCommand;
  readonly dependencyFile: Option.Option<string>;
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
 * The words of a command, every response file it names (`@"<file>"`)
 * spelled out in its place, and those its response files name in turn.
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
 * A translation unit of the build tool's compile database as clang-tidy analyses it, the compiler, then the arguments
 * that decide the parse, with the dependency file its command writes.
 */
const readCommand = Effect.fnUntraced(function* ({ command, directory, file }: CompileCommand) {
  const path = yield* Path.Path;
  const words = yield* spelledWords(commandWords(command), directory);

  const read: ReadCommand = {
    analysed: {
      arguments: Array.appendAll(Array.take(words, 1), analysedArguments(Array.drop(words, 1))),
      directory,
      file,
    },
    dependencyFile: Option.map(dependencyFileOf(words), (dependencyFile) => {
      return path.resolve(directory, dependencyFile);
    }),
  };

  return read;
});

/**
 * The project's own translation units of the compile database the build tool wrote. Fails with
 * `CompileDatabaseUnreadable` where it cannot be read or holds none.
 */
const projectCommands = Effect.fnUntraced(function* (stage: ProjectLayout) {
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
 * Makes the folder of the analysis's compile database, and the
 * build tool's folder above it, which the build tool makes none of.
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
 * Has the reflection tool generate its headers again, as the build tool does before it writes the compile database,
 * once a header of the project has changed: a generated header names the lines `GENERATED_BODY` and its like are on, so
 * clang-tidy cannot read a unit whose header has a line more or less than it had then.
 */
export const renewReflection = Effect.fn('renewReflection')(function* (engine: UnrealEngine, stage: ProjectLayout) {
  yield* runTool(compileDatabaseRun(engine, stage)).pipe(keepingResponseFiles(stage.buildFiles));
});

/**
 * Has the build tool write the compile database of the editor target, within the run's deadline,
 * and reads the project's translation units from it with the response files their commands name,
 * before those of the build take their place again ({@link keepingResponseFiles}).
 */
const readCommands = Effect.fnUntraced(function* (engine: UnrealEngine, stage: ProjectLayout) {
  yield* runTool(compileDatabaseRun(engine, stage));

  const commands = yield* projectCommands(stage);

  return yield* Effect.forEach(commands, readCommand, {
    concurrency: 1,
  });
});

/**
 * Has the build tool write the compile database of the editor target into a folder made first, then writes the
 * analysis's own beside it from the project's translation units: what clang-tidy reads.
 */
export const analysisUnits = Effect.fn('analysisUnits')(function* (engine: UnrealEngine, stage: ProjectLayout) {
  const path = yield* Path.Path;
  const database = path.join(stage.lintDatabase, ANALYSIS_FOLDER);

  yield* makeAnalysisFolder(database);

  const read = yield* readCommands(engine, stage).pipe(keepingResponseFiles(stage.buildFiles));

  yield* writeAnalysisDatabase(
    database,
    Array.map(read, ({ analysed }) => {
      return analysed;
    }),
  );

  const analysis: AnalysisUnits = {
    database,
    units: Array.map(read, ({ analysed, dependencyFile }) => {
      return {
        dependencyFile,
        file: analysed.file,
      };
    }),
  };

  return analysis;
});
