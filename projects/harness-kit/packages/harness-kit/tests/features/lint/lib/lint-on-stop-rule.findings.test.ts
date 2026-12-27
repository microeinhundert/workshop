import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, String } from 'effect';

import { ONE_INVOCATION, TWO_INVOCATIONS } from '#tests/helpers/clang-tidy-output.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Two places of one message of the TypeScript compiler.
 */
const REPEATED_MESSAGE = unindent`
  src/app.ts(1,1): error TS2322: Same.
  src/app.ts(2,1): error TS2322: Same.
`;

/**
 * What a stop answers, and what its log holds, with a changed file and a written-out linter that prints the given
 * output and fails.
 */
const stopWith = Effect.fnUntraced(function* (output: string, findings: { readonly findings?: string }) {
  const fileSystem = yield* FileSystem.FileSystem;

  const project = yield* lintProject(
    lintConfig({
      linters: [
        {
          glob: '**/*.{cpp,ts}',
          run: ['tidy', '{files}'],
          ...findings,
        },
      ],
    }),
  );

  yield* writeFiles(project.bin, {
    'output.txt': `${output}\n`,
  });
  yield* writeProgram(
    project,
    'tidy',
    unindent`
      #!/bin/sh
      cat '${project.bin}/output.txt'
      exit 1
    `,
  );
  yield* writeFiles(project.root, {
    'src/app.ts': 'one\n',
  });

  const { blocked } = yield* lintStop(project);
  const log = yield* fileSystem.readFileString(`${project.root}/.git/harness-kit/session-1/stop-output/lint.log`);

  return {
    blocked: String.replaceAll(blocked, project.root, '<root>'),
    log,
  };
});

/**
 * What a stop answers to the linter's given findings, whether they are shortened or not.
 */
const answer = (shown: string, where: string) => {
  return `\`tidy src/app.ts\` failed (exit 1). Fix these issues:\n\n${shown}\n\n${where}The full output is in <root>/.git/harness-kit/session-1/stop-output/lint.log.\nFix: Fix these issues in <root>, then end the turn again, which lints the changed files again.`;
};

layer(SESSION_STATE_LAYER)('the findings of a written-out linter', (it) => {
  it.effect(
    'findings: clang-tidy shows a diagnostic two units report once, and the log holds both',
    () => {
      return Effect.gen(function* () {
        const { blocked, log } = yield* stopWith(TWO_INVOCATIONS, {
          findings: 'clang-tidy',
        });

        assert.strictEqual(blocked, answer(ONE_INVOCATION, 'The output above is shortened. '));
        assert.strictEqual(log, `$ tidy src/app.ts\n${TWO_INVOCATIONS}\n`);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'findings: tsc shows a message at two places once with the count of the others',
    () => {
      return Effect.gen(function* () {
        const { blocked } = yield* stopWith(REPEATED_MESSAGE, {
          findings: 'tsc',
        });

        assert.strictEqual(blocked, answer('src/app.ts(1,1): error TS2322: Same. [+1 more locations, same message]', 'The output above is shortened. '));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'without findings every line is shown',
    () => {
      return Effect.gen(function* () {
        const { blocked } = yield* stopWith(REPEATED_MESSAGE, {});

        assert.strictEqual(blocked, answer(REPEATED_MESSAGE, ''));
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
