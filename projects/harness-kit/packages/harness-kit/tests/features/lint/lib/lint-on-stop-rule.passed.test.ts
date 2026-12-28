import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, type Schema } from 'effect';

import { commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, type LintProject, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A project of the given files with the given linters, in which `src/app.ts` changed.
 */
const changedProject = Effect.fnUntraced(function* (linters: readonly Schema.Json[], files: FileTree = {}) {
  const project = yield* lintProject(
    lintConfig({
      linters,
    }),
    files,
  );

  yield* writeFiles(project.root, {
    'src/app.ts': 'fine\n',
  });

  return project;
});

/**
 * How many linters a stop runs once the given files are written.
 */
const runsAfter = Effect.fnUntraced(function* (project: LintProject, files: FileTree = {}) {
  const before = yield* lintStop(project);
  yield* writeFiles(project.root, files);
  const after = yield* lintStop(project);

  return after.calls.length - before.calls.length;
});

/**
 * A linter of the changed TypeScript files.
 */
const FIRST = {
  glob: '**/*.ts',
  run: ['first', '{files}'],
};

layer(SESSION_STATE_LAYER)('what lint-on-stop does not run again', (it) => {
  it.effect(
    'a linter that passed is not run again on the same files, and is on a file that changed or came to them',
    () => {
      return Effect.gen(function* () {
        const project = yield* changedProject([FIRST]);

        const same = yield* runsAfter(project);

        const unrelated = yield* runsAfter(project, {
          'notes.md': 'text\n',
        });

        const changed = yield* runsAfter(project, {
          'src/app.ts': 'still fine\n',
        });

        const another = yield* runsAfter(project, {
          'src/other.ts': 'fine\n',
        });

        assert.deepStrictEqual([same, unrelated, changed, another], [0, 0, 1, 1]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a commit of the files a linter passed on does not run it again',
    () => {
      return Effect.gen(function* () {
        const project = yield* changedProject([FIRST], {
          'src/tracked.ts': 'one\n',
        });

        yield* writeFiles(project.root, {
          'src/tracked.ts': 'two\n',
        });

        yield* lintStop(project);
        yield* commitAll(project.root, 'the change', '2026-02-02T10:00:00Z');
        const { calls } = yield* lintStop(project);

        assert.strictEqual(calls.length, 1);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter without {files} that passed runs again when a changed file its globs take changes, and when one is deleted',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const project = yield* changedProject([
          {
            glob: '**/*.ts',
            run: ['first'],
          },
        ]);

        const same = yield* runsAfter(project);

        const changed = yield* runsAfter(project, {
          'src/app.ts': 'still fine\n',
          'src/gone.ts': 'fine\n',
        });

        const before = yield* lintStop(project);
        yield* fileSystem.remove(`${project.root}/src/gone.ts`);
        const deleted = yield* lintStop(project);

        assert.deepStrictEqual([same, changed, deleted.calls.length - before.calls.length], [0, 1, 1]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter whose command changed runs again',
    () => {
      return Effect.gen(function* () {
        const project = yield* changedProject([FIRST]);

        const changed = yield* runsAfter(project, {
          'harness.config.json': lintConfig({
            linters: [
              {
                ...FIRST,
                run: ['first', '--strict', '{files}'],
              },
            ],
          }),
        });

        assert.strictEqual(changed, 1);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter that passed runs again when a file of its rerunOn changes, which it is not given and does not run for alone',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                ...FIRST,
                rerunOn: ['**/*.d.ts', 'lint.json'],
              },
            ],
          }),
        );

        yield* writeFiles(project.root, {
          'lint.json': {
            strict: false,
          },
        });

        const alone = yield* lintStop(project);
        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const changed = yield* runsAfter(project, {
          'lint.json': {
            strict: true,
          },
        });

        const { calls } = yield* lintStop(project);

        assert.deepStrictEqual(alone.calls, []);
        assert.strictEqual(changed, 1);
        assert.deepStrictEqual(Array.dedupe(calls), [`first in ${project.root}: [src/app.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the clang-tidy preset checks a source again after a header changed',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                preset: 'clang-tidy',
              },
            ],
          }),
          {
            '.clang-tidy': "Checks: 'modernize-*'\n",
          },
        );

        yield* writeProgram(project, 'clang-tidy', `#!/bin/sh\necho "$*" >> '${project.log}'\n`);
        yield* writeFiles(project.root, {
          'include/app.h': 'int one();\n',
          'src/app.cpp': '#include "../include/app.h"\n',
        });

        const same = yield* runsAfter(project);

        const changed = yield* runsAfter(project, {
          'include/app.h': 'int two();\n',
        });

        assert.deepStrictEqual([same, changed], [0, 1]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter that passed after it corrected a file runs once more, on what it left',
    () => {
      return Effect.gen(function* () {
        const project = yield* changedProject([FIRST]);
        yield* writeProgram(
          project,
          'first',
          unindent`
            #!/bin/sh
            echo run >> '${project.log}'
            echo corrected > "$1"
          `,
        );

        yield* lintStop(project);
        const second = yield* lintStop(project);
        const third = yield* lintStop(project);

        assert.deepStrictEqual([second.calls.length, third.calls.length], [2, 2]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter that failed runs at every stop, and one that passed beside it does not',
    () => {
      return Effect.gen(function* () {
        const project = yield* changedProject([
          {
            glob: '**/*.ts',
            run: ['second', '{files}'],
          },
          {
            glob: '**/*.py',
            run: ['first', '{files}'],
          },
        ]);

        const runs = yield* runsAfter(project, {
          'src/app.py': 'bad\n',
        });

        const again = yield* runsAfter(project);

        assert.deepStrictEqual([runs, again], [1, 1]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
