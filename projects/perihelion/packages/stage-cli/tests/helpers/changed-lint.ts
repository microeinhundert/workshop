import { hermeticGit } from '@microeinhundert/git/testing';
import { printedBy, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Record, Ref, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { stageRepository } from '#tests/helpers/careless-stage.ts';
import { projectOf } from '#tests/helpers/lint-runs.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { stage } from '#tests/helpers/stage-runs.ts';
import { scriptedClangTidy, type TidyAnswer } from '#tests/helpers/stand-in-clang-tidy.ts';
import { CUES, dependencyFileOf, LASERS, SCORE_HEADER, withCompileDatabase } from '#tests/helpers/stand-in-compile-database.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * A source of the project that includes none of its headers but {@link LAYOUT_HEADER}.
 */
export const LAYOUT = 'Source/Perihelion/Private/Layout/StageLayout.cpp';

/**
 * The header {@link LAYOUT} alone includes.
 */
export const LAYOUT_HEADER = 'Source/Perihelion/Public/StageLayout.h';

/**
 * The one header of the project that a source of {@link lintedStage} includes.
 */
const headerOf = (source: string) => {
  if (source === LAYOUT) {
    return LAYOUT_HEADER;
  }

  return SCORE_HEADER;
};

/**
 * The dependency file the build writes for a source, as clang writes it for `make`: the
 * object file, a file of the build's own, the source, a header of the engine, whose folder
 * has a space in its name, two more whose short names share a line, and the project's header.
 */
const dependencyText = (project: string, source: string) => {
  const files = [
    `${project}/Intermediate/${source}.o:`,
    `${project}/Intermediate/Build/SharedDefinitions.h`,
    `${project}/${source}`,
    '/Users/Shared/Epic\\ Games/UE_5.9/Engine/Source/Runtime/Core/Public/CoreTypes.h',
    'Runtime/Core/Public/Math/Box.h Runtime/Core/Public/Math/Box2D.h',
    `${project}/${headerOf(source)}`,
  ];

  return `${Array.join(files, ' \\\n  ')}\n`;
};

/**
 * Writes the dependency files a build of the project leaves, one for each of the sources.
 */
export const withDependencyFiles = (project: string, sources: readonly string[]) => {
  return writeFiles(
    project,
    Record.fromEntries(
      Array.map(sources, (source) => {
        return Tuple.make(dependencyFileOf(source), dependencyText(project, source));
      }),
    ),
  );
};

/**
 * A stage in a git repository whose one commit holds {@link CUES}, {@link LASERS} and {@link LAYOUT} with the headers
 * they include, and the compile database of the three: built where the sources given have a dependency file each.
 */
export const lintedStage = Effect.fnUntraced(function* (built: readonly string[] = [CUES, LASERS, LAYOUT]) {
  const root = yield* stageRepository({
    '.clang-tidy': 'Checks: bugprone-*\n',
    '.gitignore': 'Intermediate/\n',
    [CUES]: '#include "Score.h"\n',
    [LASERS]: '#include "Score.h"\n',
    [LAYOUT]: '#include "StageLayout.h"\n',
    [LAYOUT_HEADER]: 'struct FStageLayout;\n',
    [SCORE_HEADER]: 'struct FScore;\n',
    'Shaders/Haze.ush': 'float Haze;\n',
    'Source/Perihelion/Perihelion.Build.cs': 'public class Perihelion {}\n',
  });

  yield* withCompileDatabase(root, [CUES, LASERS, LAYOUT]);
  yield* withDependencyFiles(root, built);

  return root;
});

/**
 * Whether a command has the build tool write its database.
 */
const isDatabaseRun = (command: ChildProcess.Command): command is ChildProcess.StandardCommand => {
  return ChildProcess.isStandardCommand(command) && Array.contains(command.args, '-Mode=GenerateClangDatabase');
};

/**
 * Has git run for real, and every other command as the spawner in context
 * starts it, the build tool once what happens while it runs has happened.
 */
const withRealGit = (childProcessSpawner: ChildProcessSpawner.ChildProcessSpawner['Service'], meanwhile: Effect.Effect<void>) => {
  return Effect.updateService(ChildProcessSpawner.ChildProcessSpawner, (scripted) => {
    return ChildProcessSpawner.make((command) => {
      if (ChildProcess.isStandardCommand(command) && command.command === 'git') {
        return childProcessSpawner.spawn(command);
      }

      return Effect.andThen(Effect.when(meanwhile, Effect.succeed(isDatabaseRun(command))), scripted.spawn(command));
    });
  });
};

/**
 * A run of `lint`: its flags, how clang-tidy answers, and what happens as the build tool writes its database.
 */
interface ChangingLint {
  readonly answer: TidyAnswer;
  readonly flags: readonly string[];
  readonly meanwhile: Effect.Effect<void>;
}

/**
 * Runs `lint` in a stage of {@link lintedStage} that changes meanwhile, with git for real, a stand-in engine and a
 * clang-tidy that answers as given: the sources it analysed or fixed, in order of their names, the command lines it
 * started beside git's, what this run printed and how it ended.
 */
export const lintChanging = Effect.fnUntraced(function* (root: string, { answer, flags, meanwhile }: ChangingLint) {
  const engine = yield* engineRoot;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const { clangTidy, requests } = yield* scriptedClangTidy(answer);

  const { logLines, value } = yield* stage(['lint', ...flags], clangTidy).pipe(
    inStage(root),
    withEnvironment({
      UNREAL_ENGINE_ROOT: engine,
    }),
    hermeticGit,
    withRealGit(childProcessSpawner, meanwhile),
    withScriptedProcesses,
    printedBy,
  );

  const asked = yield* Ref.get(requests);

  return {
    analysed: Array.sort(
      Array.map(asked, ({ file }) => {
        return String.slice(file, projectOf(file).length + 1);
      }),
      String.Order,
    ),
    lines: Array.map(value.processes, ({ line }) => {
      return line;
    }),
    printed: logLines,
    result: value.result,
  };
});

/**
 * Runs `lint` with the given flags as {@link lintChanging} does, in a stage that nothing changes meanwhile.
 */
export const lintChanged = (root: string, flags: readonly string[], answer: TidyAnswer) => {
  return lintChanging(root, {
    answer,
    flags,
    meanwhile: Effect.void,
  });
};
