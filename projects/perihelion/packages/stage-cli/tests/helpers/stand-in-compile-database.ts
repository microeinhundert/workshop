import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Record, String, Tuple } from 'effect';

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
