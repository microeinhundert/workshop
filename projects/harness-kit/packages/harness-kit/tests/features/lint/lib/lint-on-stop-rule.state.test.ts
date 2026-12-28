import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, type LintProject, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A linter that objects to every file and says something else each time, as one that prints how long it took does.
 */
const timedLinter = ({ log }: LintProject) => {
  return unindent`
    #!/bin/sh
    echo run >> '${log}'
    echo "failed in $(wc -l < '${log}') ms"
    exit "$(cat exit-code)"
  `;
};

/**
 * A project whose one linter objects to every changed TypeScript file, with the exit code the file `exit-code` holds.
 */
const failingProject = Effect.fnUntraced(function* (...run: readonly string[]) {
  const project = yield* lintProject(
    lintConfig({
      linters: [
        {
          glob: '**/*.ts',
          run,
        },
      ],
    }),
    {
      'exit-code': '1',
      'src/gone.ts': 'one\n',
    },
  );

  yield* writeProgram(project, 'timed', timedLinter(project));
  yield* writeFiles(project.root, {
    'src/app.ts': 'one\n',
  });

  return project;
});

/**
 * Whether a stop is blocked after the given change to the project.
 */
const blockedAfter = Effect.fnUntraced(function* (project: LintProject, change: Effect.Effect<unknown, never, FileSystem.FileSystem> = Effect.void) {
  yield* change;

  const { blocked } = yield* lintStop(project);

  return String.isNonEmpty(blocked);
});

layer(SESSION_STATE_LAYER)('what lint-on-stop blocks once for', (it) => {
  it.effect(
    'the same files as they are block once, whatever the linter writes, and a change to one of them, another file or another exit code blocks again',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const project = yield* failingProject('timed', '{files}');

        /**
         * Writes a file of the project.
         */
        const write = (name: string, text: string) => {
          return Effect.orDie(fileSystem.writeFileString(`${project.root}/${name}`, text));
        };

        const first = yield* blockedAfter(project);
        const same = yield* blockedAfter(project);
        const unrelated = yield* blockedAfter(project, write('notes.md', 'text\n'));
        const changed = yield* blockedAfter(project, write('src/app.ts', 'two\n'));
        const changedSame = yield* blockedAfter(project);
        const code = yield* blockedAfter(project, write('exit-code', '2'));

        assert.deepStrictEqual([first, same, unrelated, changed, changedSame, code], [true, false, false, true, false, true]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter without {files} blocks again when a changed file its globs take changes, and when one is deleted',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const project = yield* failingProject('timed', '.');

        const first = yield* blockedAfter(project);
        const same = yield* blockedAfter(project);
        const changed = yield* blockedAfter(project, Effect.orDie(fileSystem.writeFileString(`${project.root}/src/app.ts`, 'two\n')));
        const deleted = yield* blockedAfter(project, Effect.orDie(fileSystem.remove(`${project.root}/src/gone.ts`)));
        const deletedSame = yield* blockedAfter(project);

        assert.deepStrictEqual([first, same, changed, deleted, deletedSame], [true, false, true, true, false]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter that writes what it corrects blocks once for the files it left',
    () => {
      return Effect.gen(function* () {
        const project = yield* failingProject('timed', '{files}');

        yield* writeProgram(project, 'timed', '#!/bin/sh\necho corrected > "$1"\necho "left one"\nexit 1\n');

        const first = yield* blockedAfter(project);
        const same = yield* blockedAfter(project);

        assert.deepStrictEqual([first, same], [true, false]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
