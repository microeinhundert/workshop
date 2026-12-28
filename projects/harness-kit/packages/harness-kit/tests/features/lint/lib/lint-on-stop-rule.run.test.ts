import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Record, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { loggedCalls, writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A changed file no stand-in linter objects to.
 */
const CHANGED = {
  'src/app.ts': 'good();\n',
};

/**
 * A linter entry that runs the given program on the TypeScript files.
 */
const linting = (...run: readonly string[]) => {
  return {
    glob: '**/*.ts',
    run,
  };
};

/**
 * What a stop answers with a changed TypeScript file and the linter `odd`, a stand-in of the given script.
 */
const answerOf = Effect.fnUntraced(function* (script: string) {
  const project = yield* lintProject(
    lintConfig({
      linters: [linting('odd', '{files}')],
    }),
  );

  yield* writeProgram(project, 'odd', script);
  yield* writeFiles(project.root, CHANGED);

  const outcome = yield* lintStop(project);

  return String.replaceAll(outcome.blocked, project.root, '<root>');
});

layer(SESSION_STATE_LAYER)('how a linter runs at a stop', (it) => {
  it.effect(
    'a missing program blocks the stop with its hint and the install command, beside what the other linters found',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                ...linting('node_modules/.bin/eslint', '{files}'),
                missingHint: 'run {install}; a fresh worktree has no node_modules',
              },
              linting('golangci-lint', 'run'),
              linting('first', '{files}'),
            ],
          }),
          {
            'package-lock.json': '{}\n',
            'package.json': '{}\n',
          },
        );

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad();\n',
        });

        const { blocked } = yield* lintStop(project);
        const again = yield* lintStop(project);

        assert.strictEqual(
          blocked,
          unindent`
            node_modules/.bin/eslint is missing, so the changed files it takes were not linted; run \`npm ci\`; a fresh worktree has no node_modules.

            golangci-lint is not on PATH, so the changed files it takes were not linted.

            \`first src/app.ts\` failed (exit 1). Fix these issues:

            src/app.ts:1:bad();

            The full output is in ${project.root}/.git/harness-kit/session-1/stop-output/lint.log.
            Fix: Fix these issues and make every linter run in ${project.root}, then end the turn again, which lints the changed files again.
          `,
        );
        assert.strictEqual(again.blocked, '');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a program put before the command where a file is in the folder is the one that runs',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                ...linting('first', '{files}'),
                wrapIf: {
                  file: 'Gemfile.lock',
                  prefix: ['second', 'exec'],
                },
              },
            ],
          }),
          {
            'Gemfile.lock': '',
          },
        );

        yield* writeFiles(project.root, CHANGED);
        const { calls } = yield* lintStop(project);

        assert.deepStrictEqual(calls, [`second in ${project.root}: [exec] [first] [src/app.ts]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter ended by a signal, one that cannot be started and one that fails in silence block the stop, each saying what became of it',
    () => {
      return Effect.gen(function* () {
        const killed = yield* answerOf('#!/bin/sh\necho out of memory >&2\nkill -SEGV $$\n');
        const unstartable = yield* answerOf('#!/nowhere/interpreter\n');
        const silent = yield* answerOf('#!/bin/sh\nexit 3\n');

        assert.strictEqual(
          killed,
          unindent`
            \`odd src/app.ts\` was ended by SIGSEGV, so the changed files it takes were not linted.

            out of memory

            The full output is in <root>/.git/harness-kit/session-1/stop-output/lint.log.
            Fix: Make every linter run in <root>, then end the turn again, which lints the changed files again.
          `,
        );
        assert.strictEqual(
          unstartable,
          unindent`
            \`odd src/app.ts\` could not be run (NotFound), so the changed files it takes were not linted.
            Fix: Make every linter run in <root>, then end the turn again, which lints the changed files again.
          `,
        );
        assert.match(silent, /^`odd src\/app\.ts` failed \(exit 3\) and wrote nothing\.\n/u);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'what a linter writes to standard output and to standard error reaches the agent, shortened by maxLines and maxLineChars, and whole in the log with the command',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const project = yield* lintProject(
          lintConfig({
            linters: [linting('odd', '{files}')],
            output: {
              maxLineChars: 20,
              maxLines: 3,
            },
          }),
        );

        const long = String.repeat('x', 40);

        yield* writeProgram(
          project,
          'odd',
          unindent`
            #!/bin/sh
            echo "on error" >&2
            echo ${long}
            echo second
            echo third
            exit 1
          `,
        );
        yield* writeFiles(project.root, CHANGED);

        const { blocked } = yield* lintStop(project);
        const log = yield* fileSystem.readFileString(`${project.root}/.git/harness-kit/session-1/stop-output/lint.log`);

        assert.include(blocked, String.repeat('x', 20));
        assert.notInclude(blocked, String.repeat('x', 21));
        assert.include(blocked, 'second');
        assert.notInclude(blocked, 'third');
        assert.include(blocked, '/.git/harness-kit/session-1/stop-output/lint.log');
        assert.strictEqual(log, `$ odd src/app.ts\n${long}\nsecond\nthird\non error\n`);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'more files than one command line takes are linted in batches, all of them even after one fails, and a long command is shown short',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [linting('counter', '{files}')],
          }),
        );

        yield* writeProgram(
          project,
          'counter',
          unindent`
            #!/bin/sh
            echo "$#" >> '${project.log}'
            echo "counted $#"
            exit 1
          `,
        );

        const folder = `src/${String.repeat('d', 200)}`;

        const names = Array.makeBy(400, (index) => {
          return `${folder}/${String.padStart(`${index}`, 200, '0')}.ts`;
        });

        yield* writeFiles(
          project.root,
          Record.fromIterableWith(names, (name) => {
            return [name, ''];
          }),
        );

        const { blocked } = yield* lintStop(project);
        const counts = yield* loggedCalls(project.log);

        assert.deepStrictEqual(counts, ['320', '80']);
        assert.match(blocked, /\[301 more arguments cut\] failed \(exit 1\)[^]+counted 320[^]+\[61 more arguments cut\] failed \(exit 1\)[^]+counted 80/u);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a command one word too long to show says so of one argument',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [linting('first', ...Array.makeBy(20, String.String))],
          }),
        );

        yield* writeProgram(project, 'first', '#!/bin/sh\nexit 1\n');
        yield* writeFiles(project.root, CHANGED);

        const { blocked } = yield* lintStop(project);

        assert.include(blocked, '`first 0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18` [1 more argument cut] failed (exit 1) and wrote nothing.');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
