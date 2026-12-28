import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, String } from 'effect';

import { commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop, untouchedLintProject } from '#tests/helpers/lint-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A linter that takes the TypeScript files below `src/`.
 */
const FIRST = {
  glob: 'src/**/*.ts',
  run: ['first', '--strict', '{files}'],
};

/**
 * A linter that takes the same files and names none, so it lints the folder itself.
 */
const WHOLE = {
  glob: 'src/**/*.ts',
  run: ['second', 'src', '--since={diff_base}', '{diff_base}'],
};

layer(SESSION_STATE_LAYER)('lint-on-stop', (it) => {
  it.effect(
    'a written-out linter blocks the stop while its command fails on a changed file, and lets it end once the command passes',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [FIRST],
          }),
        );

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad();\n',
        });
        const failing = yield* lintStop(project);

        yield* writeFiles(project.root, {
          'src/app.ts': 'good();\n',
        });
        const passing = yield* lintStop(project);

        const fileSystem = yield* FileSystem.FileSystem;
        const log = `${project.root}/.git/harness-kit/session-1/stop-output/lint.log`;
        const kept = yield* fileSystem.exists(log);

        assert.strictEqual(
          failing.blocked,
          unindent`
            \`first --strict src/app.ts\` failed (exit 1). Fix these issues:

            src/app.ts:1:bad();

            The full output is in ${log}.
            Fix: Fix these issues in ${project.root}, then end the turn again, which lints the changed files again.
          `,
        );
        assert.strictEqual(passing.blocked, '');
        assert.isFalse(kept);
        assert.deepStrictEqual(failing.calls, [`first in ${project.root}: [--strict] [src/app.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter receives the changed files its globs take, committed in the session, uncommitted and untracked, each as its own argument under its own name, and no deleted one',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                glob: ['src/**/*.ts', '*.ts'],
                run: ['first', '{files}', '--', '{files}'],
              },
            ],
          }),
          {
            'src/edited.ts': 'one\n',
            'src/gone.ts': 'one\n',
            'src/same.ts': 'one\n',
          },
        );

        yield* writeFiles(project.root, {
          'docs/guide.md': 'text\n',
          'src/committed.ts': 'one\n',
        });
        yield* commitAll(project.root, 'in the session', '2026-02-02T10:00:00Z');

        yield* writeFiles(project.root, {
          '--fix.ts': 'one\n',
          'src/a b.ts': 'one\n',
          'src/edited.ts': 'two\n',
          'src/price$$list$&{diff_base}.ts': 'one\n',
        });
        yield* fileSystem.remove(`${project.root}/src/gone.ts`);

        const outcome = yield* lintStop(project);
        const files = '[src/committed.ts] [src/edited.ts] [./--fix.ts] [src/a b.ts] [src/price$$list$&{diff_base}.ts]';

        assert.deepStrictEqual(outcome.calls, [`first in ${project.root}: ${files} [--] ${files}`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a changed file whose path starts with `@` or a dash is passed behind `./`, so it is read as no response file and no option',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                glob: '**/*.ts',
                run: ['first', '{files}'],
              },
            ],
          }),
        );

        yield* writeFiles(project.root, {
          '--fix.ts': '',
          '@types.ts': '',
          '@types/app.ts': '',
          'src/@types.ts': '',
        });

        const outcome = yield* lintStop(project);

        assert.deepStrictEqual(outcome.calls, [`first in ${project.root}: [./--fix.ts] [./@types.ts] [./@types/app.ts] [src/@types.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a command without {files} runs once when a file it takes changed, a deleted one too, with the diff base in any argument',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const project = yield* lintProject(
          lintConfig({
            linters: [WHOLE],
          }),
          {
            'src/gone.ts': 'one\n',
            'src/left.ts': 'bad\n',
          },
        );

        const unchanged = yield* lintStop(project);
        yield* fileSystem.remove(`${project.root}/src/gone.ts`);
        const deleted = yield* lintStop(project);

        assert.deepStrictEqual(unchanged.calls, []);
        assert.deepStrictEqual(deleted.calls, [`second in ${project.root}: [src] [--since=${project.first}] [${project.first}]`]);
        assert.include(deleted.blocked, 'src/left.ts:1:bad');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'every linter that takes a changed file runs, in the order written, and all failures are in one answer',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              WHOLE,
              FIRST,
              {
                glob: '**/*.md',
                run: ['first', '--docs', '{files}'],
              },
              {
                glob: '**/*.py',
                run: ['first', '--python', '{files}'],
              },
              {
                glob: '**/*',
                run: ['first', '--elsewhere', '{files}'],
                whenFile: 'elsewhere.json',
              },
            ],
          }),
        );

        yield* writeFiles(project.root, {
          'docs/guide.md': 'fine\n',
          'src/app.ts': 'bad();\n',
        });

        const outcome = yield* lintStop(project);

        const names = Array.map(outcome.calls, (call) => {
          return String.replace(call, ` in ${project.root}:`, '');
        });

        assert.deepStrictEqual(names, [`second [src] [--since=${project.first}] [${project.first}]`, 'first [--strict] [src/app.ts]', 'first [--docs] [docs/guide.md]']);
        assert.match(outcome.blocked, /`second src [^`]+` failed \(exit 1\)[^]+src\/app\.ts:1:bad[^]+`first --strict src\/app\.ts` failed \(exit 1\)[^]+src\/app\.ts:1:bad/u);
        assert.notInclude(outcome.blocked, '--docs');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a session that changed nothing is not blocked, whatever the working copy holds',
    () => {
      return Effect.gen(function* () {
        const project = yield* untouchedLintProject(
          lintConfig({
            linters: [FIRST, WHOLE],
          }),
        );

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad();\n',
        });

        const outcome = yield* lintStop(project);

        assert.deepStrictEqual(outcome, {
          blocked: '',
          calls: [],
          noted: '',
        });
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
