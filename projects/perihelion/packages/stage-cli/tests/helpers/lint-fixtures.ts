import { writeFiles } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Effect, Number, Option, pipe, Record, Ref, String, Tuple } from 'effect';

import { ClangTidy } from '#src/features/source-lint/api/clang-tidy.ts';
import type { TidyRequest, TidyRun } from '#src/features/source-lint/model/clang-tidy-port.ts';
import { ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';

/**
 * The major version of the LLVM the workspace pins: the pinned
 * clang-format's, read from the same package as production reads it.
 */
export const PINNED_MAJOR = Array.headNonEmpty(String.split(formatter.version, '.'));

/**
 * A version of an LLVM one major below the one the workspace pins.
 */
export const OLDER_VERSION = `${pipe(Number.parse(PINNED_MAJOR), Option.getOrThrow, Number.decrement)}.1.0`;

/**
 * The project's own sources the stand-in compile database lists, relative to the project.
 */
export const CUES = 'Source/Perihelion/Private/Score/Cues.cpp';

/**
 * A second source of the project, which includes the same header as {@link CUES}.
 */
export const LASERS = 'Source/Perihelion/Private/Score/Lasers.cpp';

/**
 * The header {@link CUES} and {@link LASERS} both include.
 */
export const SCORE_HEADER = 'Source/Perihelion/Private/Score/Score.h';

/**
 * What a lint that stopped while it fixed {@link SCORE_HEADER} through {@link CUES} says on standard error.
 */
export const STOPPED_IN_HEADER = `The lint stopped while it fixed a header through ${CUES}, so the reflection headers may be stale, and clang-tidy then reports errors that are none: run \`npm run unreal:build\`, which generates them again.`;

/**
 * The folder the build tool writes the compile database into, relative to the project.
 */
export const LINT_FOLDER = 'Intermediate/Lint';

/**
 * The words the response file every translation unit names in turn holds, a line
 * each, as the build tool writes them: what the analysis keeps and what it drops.
 */
const SHARED_RESPONSE_FILE = '-std=c++20\n-Werror\n-I"Runtime/Core/Public"\n-include-pch "/build/SharedPCH.h.pch"\n';

/**
 * A translation unit of the compile database the build tool writes: Xcode's
 * compiler with the unit's response file, relative to the command's folder.
 */
const compileCommand = (project: string, source: string) => {
  return {
    command: `"/usr/bin/clang++" @"${String.replace(source, /^.*\//u, '')}.o.rsp"`,
    directory: `${project}/${LINT_FOLDER}`,
    file: `${project}/${source}`,
  };
};

/**
 * The dependency file the build writes for a translation unit as it compiles it, relative to the project.
 */
export const dependencyFileOf = (source: string) => {
  return `Intermediate/Build/Mac/arm64/UnrealEditor/Development/Perihelion/${String.replace(source, /^.*\//u, '')}.d`;
};

/**
 * The response file of a translation unit: what only the build needs, the shared response file, the source and the
 * object file, and the dependency file the build writes beside it ({@link dependencyFileOf}).
 */
const responseFile = (project: string, source: string) => {
  return `-c\n-pipe\n@"Shared.rsp"\n"${project}/${source}"\n-o "${project}/Intermediate/${source}.o"\n-MD -MF"${project}/${dependencyFileOf(source)}"\n`;
};

/**
 * Writes into a project the compile database the build tool would write for it, with the
 * response files its commands name: a translation unit for each of the given sources, and
 * one of the engine's and one the reflection tool generated, which the lint leaves out.
 */
export const withCompileDatabase = Effect.fnUntraced(function* (project: string, sources: readonly string[]) {
  const engineUnit = {
    command: '"/usr/bin/clang++" @"Optional.cpp.o.rsp"',
    directory: '/engine/Engine/Source',
    file: '/engine/Engine/Source/Runtime/Core/Private/Misc/Optional.cpp',
  };

  const generatedUnit = compileCommand(project, 'Intermediate/Build/Mac/UnrealEditor/Inc/Perihelion/UHT/PerihelionStage.gen.cpp');

  const units = Array.map(sources, (source) => {
    return compileCommand(project, source);
  });

  yield* writeFiles(project, {
    [`${LINT_FOLDER}/compile_commands.json`]: [engineUnit, ...units, generatedUnit],
    [`${LINT_FOLDER}/Shared.rsp`]: SHARED_RESPONSE_FILE,
    ...Record.fromEntries(
      Array.map(sources, (source) => {
        return Tuple.make(`${LINT_FOLDER}/${String.replace(source, /^.*\//u, '')}.o.rsp`, responseFile(project, source));
      }),
    ),
  });
});

/**
 * How the stand-in clang-tidy answers a run: what it prints for a request (an
 * analysis, or a run that applies fixes), given whether a run has applied fixes to its
 * file already and the requests of the runs before it, and the exit code it ends with.
 */
export type TidyAnswer = (request: TidyRequest, isFixed: boolean, earlier: readonly TidyRequest[]) => TidyRun;

/**
 * A run that prints the given text and ends with 0.
 */
export const printingTidy = (output: string): TidyRun => {
  return {
    exitCode: 0,
    output,
  };
};

/**
 * A stand-in clang-tidy that answers each run as `answer` says and records every request, and the requests so far.
 */
export const scriptedClangTidy = Effect.fnUntraced(function* (answer: TidyAnswer) {
  const requests = yield* Ref.make<readonly TidyRequest[]>([]);

  /**
   * Records a run and answers it, knowing whether an earlier run applied fixes to its file, and the earlier runs.
   */
  const run = Effect.fnUntraced(function* (request: TidyRequest) {
    const before = yield* Ref.getAndUpdate(requests, Array.append(request));

    const isFixed = Array.some(before, ({ file, fixes }) => {
      return file === request.file && Option.isSome(fixes);
    });

    return answer(request, isFixed, before);
  });

  return {
    clangTidy: ClangTidy.of({
      find: Effect.succeed({
        run,
        version: formatter.version,
      }),
    }),
    requests,
  };
});

/**
 * A clang-tidy that is not installed.
 */
export const MISSING_CLANG_TIDY = ClangTidy.of({
  find: Effect.failSync(() => {
    return ClangTidyUnusable.make({
      message: 'The stand-in clang-tidy is not installed.',
    });
  }),
});
