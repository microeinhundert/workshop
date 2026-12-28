import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, type Schema, String } from 'effect';

import { lintConfig, type LintOutcome, type LintProject, lintProject, lintStop, recordingLinter } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';

/**
 * What a project a preset lints is made of: the files its first commit holds, those the session changed since, and the
 * stand-in programs it has.
 */
interface PresetProject {
  readonly changed: FileTree;
  readonly files?: FileTree;
  /**
   * The installed programs, as a preset names them: `rubocop` is put on `PATH`, `node_modules/.bin/eslint` into the
   * project.
   */
  readonly programs?: readonly string[];
}

/**
 * What a stop did in a project a preset lints, with the folder it did it in.
 */
export interface PresetOutcome extends LintOutcome {
  readonly root: string;
}

/**
 * Installs a stand-in program of a preset, which records its calls and finds nothing.
 */
const installProgram = Effect.fnUntraced(function* (project: LintProject, program: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = String.includes(program, '/') ? path.join(project.root, path.dirname(program)) : project.bin;

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* writeProgram(
    {
      bin: folder,
    },
    path.basename(program),
    recordingLinter(project.log),
  );
});

/**
 * A project linted by the given entries alone, with its programs installed and the given files changed by the session.
 */
const presetProject = Effect.fnUntraced(function* (linters: readonly Schema.Json[], { changed, files = {}, programs = [] }: PresetProject) {
  const project = yield* lintProject(
    lintConfig({
      linters,
    }),
    {
      '.gitignore': 'node_modules/\n',
      ...files,
    },
  );

  yield* Effect.forEach(
    programs,
    (program) => {
      return installProgram(project, program);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
  yield* writeFiles(project.root, changed);

  return project;
});

/**
 * Ends a turn in a project of the given entries and files. `PATH` holds nothing but the installed programs, since the
 * machine's own folders may hold the real ones.
 */
export const presetStop = Effect.fnUntraced(function* (linters: readonly Schema.Json[], made: PresetProject) {
  const project = yield* presetProject(linters, made);

  const outcome = yield* lintStop({
    ...project,
    variables: {
      PATH: project.bin,
    },
  });

  const ended: PresetOutcome = {
    ...outcome,
    root: project.root,
  };

  return ended;
});
