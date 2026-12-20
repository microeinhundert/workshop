import { Array, Console, Duration, Effect, FileSystem, Option, Path, Schema, String } from 'effect';
import { CliError } from 'effect/cli';

import { ClangTidy } from '#src/shared/api/clang-tidy.ts';
import { runEngineWithin } from '#src/shared/api/engine-process.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';
import type { FoundClangTidy } from '#src/shared/model/clang-tidy-port.ts';
import { analysedArguments, type AnalysedCommand, AnalysisDatabase, commandWords, type CompileCommand, CompileDatabase, isProjectSource } from '#src/shared/model/compile-database.ts';
import { compileDatabaseRun } from '#src/shared/model/engine-runs.ts';
import { AnalysisDatabaseUnwritable, ClangTidyFailed, type ClangTidyTimedOut, CompileDatabaseUnreadable, LintFindingsReported, LintUnitsFailed } from '#src/shared/model/lint-failures.ts';
import { findingsIn, type LintFinding, outputTail, printedFinding, sortedFindings } from '#src/shared/model/lint-finding.ts';
import { isSafelyFixed, safeFixChecksOf } from '#src/shared/model/lint-fixes.ts';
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
 * How many translation units clang-tidy analyses at once: one per performance core of the M2 Max, which analyses the
 * stage's hundred-odd units in about three minutes so.
 */
export const LINT_CONCURRENCY = 8;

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
 * Why clang-tidy has no verdict on a translation unit.
 */
type UnitFailure = ClangTidyFailed | ClangTidyTimedOut;

/**
 * What a run of clang-tidy over one translation unit found.
 */
interface UnitFindings {
  readonly file: string;
  readonly findings: readonly LintFinding[];
}

/**
 * The analysis's own compile database, and the source file of each of its translation units.
 */
interface AnalysisUnits {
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
const analysisUnits = Effect.fnUntraced(function* (engine: UnrealEngine, stage: StageLayout) {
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

/**
 * Analyses one translation unit with clang-tidy, reading the compile database in the given folder: what it found in
 * the project's C++. Fails with `ClangTidyFailed` where clang-tidy ends with another code than 0 and reports nothing
 * (a compile error is a finding of its own, `clang-diagnostic-error`).
 */
const findingsOfUnit = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const run = yield* clangTidy.run({
      database,
      file,
      fixes: Option.none(),
      root,
    });

    const findings = findingsIn(run.output, root);

    if (run.exitCode !== 0 && !Array.isReadonlyArrayNonEmpty(findings)) {
      return yield* ClangTidyFailed.make({
        file,
        message: `clang-tidy ended with exit code ${run.exitCode} on ${file} without reporting a finding.`,
        output: outputTail(run.output),
      });
    }

    const unit: UnitFindings = {
      file,
      findings,
    };

    return unit;
  });
};

/**
 * Applies the fixes of the safely fixed checks among a translation unit's findings, then analyses it again: what is
 * left. A unit with no such finding is left as it is. Fails with `ClangTidyFailed`, quoting clang-tidy, where it
 * refuses the fixes: it ends with another code than 0 for a unit that does not compile, and applies none.
 */
const fixedUnit = (clangTidy: FoundClangTidy, root: string, database: string) => {
  return Effect.fnUntraced(function* (unit: UnitFindings) {
    const path = yield* Path.Path;
    const fixes = safeFixChecksOf(unit.findings);

    if (!Array.isReadonlyArrayNonEmpty(fixes)) {
      return unit;
    }

    const checks = Array.join(fixes, ', ');

    const fixRun = yield* clangTidy.run({
      database,
      file: unit.file,
      fixes: Option.some(fixes),
      root,
    });

    if (fixRun.exitCode !== 0) {
      return yield* ClangTidyFailed.make({
        file: unit.file,
        message: `clang-tidy refused to fix ${checks} in ${path.relative(root, unit.file)}: it ended with exit code ${fixRun.exitCode}.`,
        output: outputTail(fixRun.output),
      });
    }

    yield* Console.log(`fixed ${checks} through ${path.relative(root, unit.file)}`);

    return yield* findingsOfUnit(clangTidy, root, database)(unit.file);
  });
};

/**
 * What the message of the lint's failure adds where some findings are of checks whose fixes `--fix` applies.
 */
const fixHint = (findings: readonly LintFinding[]) => {
  const fixable = Array.filter(findings, isSafelyFixed);

  if (!Array.isReadonlyArrayNonEmpty(fixable)) {
    return '';
  }

  return `; \`npm run unreal:lint -- --fix\` fixes ${fixable.length} of them, whose checks' fixes only rewrite in place, then \`npm run fmt:source\` lays the fixed code out`;
};

/**
 * Prints every finding, each once, in the order of its place: the findings it printed.
 */
const printFindings = Effect.fnUntraced(function* (units: readonly UnitFindings[]) {
  const findings = sortedFindings(
    Array.flatMap(units, ({ findings: found }) => {
      return found;
    }),
  );

  yield* Effect.forEach(
    findings,
    (finding) => {
      return Console.log(printedFinding(finding));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return findings;
});

/**
 * The failure of a lint some of whose translation units failed: how many of all, what it found in the others, and each
 * unit's failure as a person reads it.
 */
const unitsFailed = (failed: readonly UnitFailure[], total: number, findings: readonly LintFinding[]) => {
  const found = Array.isReadonlyArrayNonEmpty(findings) ? `, and found ${findings.length} problems in the others, listed above` : '';

  const reasons = Array.map(failed, (failure) => {
    return `- ${failure[CliError.userMessage]}`;
  });

  return LintUnitsFailed.make({
    files: Array.map(failed, ({ file }) => {
      return file;
    }),
    message: `clang-tidy did not finish ${failed.length} of the ${total} translation units of Source/${found}:\n${Array.join(reasons, '\n')}`,
  });
};

/**
 * Prints every finding, each once, in the order of its place; then fails with `LintUnitsFailed` where a translation
 * unit failed, with `LintFindingsReported` where there is any finding, and prints that clang-tidy found nothing
 * otherwise.
 */
const reportUnits = Effect.fnUntraced(function* (units: readonly UnitFindings[], failed: readonly UnitFailure[], version: string) {
  const findings = yield* printFindings(units);

  if (Array.isReadonlyArrayNonEmpty(failed)) {
    return yield* unitsFailed(failed, units.length + failed.length, findings);
  }

  if (!Array.isReadonlyArrayNonEmpty(findings)) {
    return yield* Console.log(`clang-tidy ${version} found nothing in the ${units.length} translation units of Source/`);
  }

  return yield* LintFindingsReported.make({
    count: findings.length,
    message: `clang-tidy ${version} found ${findings.length} problems in the C++ of Source/, listed above${fixHint(findings)}.`,
  });
});

/**
 * Analyses the project's C++ with clang-tidy, in the checks of its `.clang-tidy`, over the compile database the build
 * tool writes, every translation unit to its end, and prints every finding; with `shouldFix`, applies the fixes of the
 * safely fixed checks first and prints what is left. Fails with `LintUnitsFailed` where a unit failed, after printing
 * the others' findings, and with `LintFindingsReported` where anything is found.
 */
export const lintSources = Effect.fn('lintSources')(function* (shouldFix: boolean) {
  const { engine, stage } = yield* readyStage;
  const clangTidy = yield* ClangTidy;
  const found = yield* clangTidy.find;
  const { database, files } = yield* analysisUnits(engine, stage);

  const [analysed, failed] = yield* Effect.partition(files, findingsOfUnit(found, stage.root, database), {
    concurrency: LINT_CONCURRENCY,
  });

  if (!shouldFix) {
    return yield* reportUnits(analysed, failed, found.version);
  }

  const [left, unfixed] = yield* Effect.partition(analysed, fixedUnit(found, stage.root, database), {
    concurrency: 1,
  });

  return yield* reportUnits(left, Array.appendAll(failed, unfixed), found.version);
});
