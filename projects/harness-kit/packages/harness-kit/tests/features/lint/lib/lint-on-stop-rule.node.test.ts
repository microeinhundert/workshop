import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { presetStop } from '#tests/helpers/preset-linting.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Changed files of a Node project. Each of its linters knows itself which of them it reads.
 */
const CHANGED: FileTree = {
  'app/[id]/page.tsx': '',
  'app/main.js': '',
  'README.md': '',
};

/**
 * The changed files, as a stand-in program records them.
 */
const TAKEN = '[README.md] [app/[id]/page.tsx] [app/main.js]';

/**
 * The linters of a Node project a preset names, as their stand-ins.
 */
const PROGRAMS = ['node_modules/.bin/biome', 'node_modules/.bin/eslint', 'node_modules/.bin/oxlint', 'node_modules/.bin/tsc'];

layer(SESSION_STATE_LAYER)('lint-on-stop for Node', (it) => {
  it.effect(
    'the biome preset lints every changed file, and passes over those Biome does not know or the project ignores, where any of the files Biome reads its configuration from is',
    () => {
      return Effect.gen(function* () {
        const outcomes = yield* Effect.forEach(
          ['biome.json', 'biome.jsonc', '.biome.json', '.biome.jsonc'],
          (marker) => {
            return presetStop(
              [
                {
                  preset: 'biome',
                },
              ],
              {
                changed: CHANGED,
                files: {
                  [marker]: '{}\n',
                },
                programs: PROGRAMS,
              },
            );
          },
          {
            concurrency: 1,
          },
        );

        const calls = Array.map(outcomes, (outcome) => {
          return outcome.calls;
        });

        const expected = Array.map(outcomes, ({ root }) => {
          return [`biome in ${root}: [lint] [--files-ignore-unknown=true] [--no-errors-on-unmatched] ${TAKEN}`];
        });

        assert.deepStrictEqual(calls, expected);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the eslint and the oxlint preset lint every changed file and pass over those the project ignores, whatever the name of its configuration file',
    () => {
      return Effect.gen(function* () {
        const { calls, root } = yield* presetStop(
          [
            {
              preset: 'eslint',
            },
            {
              preset: 'oxlint',
            },
          ],
          {
            changed: CHANGED,
            programs: PROGRAMS,
          },
        );

        assert.deepStrictEqual(calls, [`eslint in ${root}: [--no-warn-ignored] ${TAKEN}`, `oxlint in ${root}: [--no-error-on-unmatched-pattern] ${TAKEN}`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the tsc preset checks the folder once when TypeScript files changed, however many',
    () => {
      return Effect.gen(function* () {
        const { calls, root } = yield* presetStop(
          [
            {
              preset: 'tsc',
            },
          ],
          {
            changed: {
              'app/a.ts': '',
              'app/b.tsx': '',
              'app/c.mts': '',
            },
            files: {
              'tsconfig.json': '{}\n',
            },
            programs: PROGRAMS,
          },
        );

        assert.deepStrictEqual(calls, [`tsc in ${root}: [--noEmit] [--pretty] [false]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'neither the biome nor the tsc preset runs without its configuration, and tsc not for a change it does not read',
    () => {
      return Effect.gen(function* () {
        const linters = [
          {
            preset: 'biome',
          },
          {
            preset: 'tsc',
          },
        ];

        const unconfigured = yield* presetStop(linters, {
          changed: {
            'app/a.ts': '',
          },
          programs: PROGRAMS,
        });

        const unread = yield* presetStop(linters, {
          changed: {
            'app/main.js': '',
            'README.md': '',
          },
          files: {
            'tsconfig.json': '{}\n',
          },
          programs: PROGRAMS,
        });

        assert.deepStrictEqual([unconfigured.blocked, unconfigured.calls], ['', []]);
        assert.deepStrictEqual([unread.blocked, unread.calls], ['', []]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the tsc preset shows a message several places have once',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                preset: 'tsc',
              },
            ],
          }),
          {
            'tsconfig.json': '{}\n',
          },
        );

        yield* writeFiles(project.root, {
          'app/a.ts': '',
          'node_modules/.bin/tsc': '',
        });
        yield* writeProgram(
          {
            bin: `${project.root}/node_modules/.bin`,
          },
          'tsc',
          unindent`
            #!/bin/sh
            echo "a.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'."
            echo "b.ts(9,3): error TS2322: Type 'string' is not assignable to type 'number'."
            echo "b.ts(12,3): error TS2322: Type 'string' is not assignable to type 'number'."
            exit 1
          `,
        );
        const { blocked } = yield* lintStop(project);

        assert.include(
          blocked,
          unindent`
            \`node_modules/.bin/tsc --noEmit --pretty false\` failed (exit 1). Fix these issues:

            a.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'. [+2 more locations, same message]
          `,
        );
        assert.notInclude(blocked, 'b.ts');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a missing Node linter blocks the stop with the install command of the project',
    () => {
      return Effect.gen(function* () {
        const { blocked, root } = yield* presetStop(
          [
            {
              preset: 'eslint',
            },
          ],
          {
            changed: CHANGED,
            files: {
              'package-lock.json': '{}\n',
            },
          },
        );

        assert.strictEqual(
          blocked,
          unindent`
            node_modules/.bin/eslint is missing, so the changed files it takes were not linted; run \`npm ci\`; a fresh worktree has no node_modules.
            Fix: Make every linter run in ${root}, then end the turn again, which lints the changed files again.
          `,
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
