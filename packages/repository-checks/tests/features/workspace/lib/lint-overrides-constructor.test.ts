import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect } from 'effect';

import { LINT_OVERRIDES_CONSTRUCTOR } from '#src/features/workspace/lib/lint-overrides-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * The id every Violation of the Check carries.
 */
const ENTRY = CheckIdSchema.make('lint-overrides');

/**
 * A configuration the packages of a repository take their shared overrides from: one for every suite, and one for a
 * file none of them holds.
 */
const SHARED = unindent`
  export const SHARED = [
    { files: ['tests/**'], rules: {} },
    { files: ['src/moved.ts'], rules: {} },
  ];
`;

layer(NodeServices.layer)('Lint overrides', (it) => {
  it.effect('reports each file pattern of a package that matches no file of it, and passes one that does', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: '@demo/kit',
        },
        'packages/kit/src/scan.ts': 'export {};\n',
        'packages/kit/vite.config.ts': unindent`
          export default {
            lint: {
              overrides: [
                { files: ['src/scan.ts', 'src/gone.ts'], rules: {} },
                { files: ['src/**/*.ts', './src/scan.ts', '*.config.ts', 'scan.ts'], rules: {} },
                { files: ['gone.ts'], rules: {} },
              ],
            },
          };
        `,
        'packages/other/package.json': {
          name: '@demo/other',
        },
        'packages/other/src/gone.ts': 'export {};\n',
        'packages/plain/package.json': {
          name: '@demo/plain',
        },
        'packages/plain/vite.config.ts': 'export default {};\n',
      });

      const check = yield* builtCheck(LINT_OVERRIDES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: ENTRY,
          fix: 'Remove the pattern from the override, and the override where it names no other, or write the path its file moved to.',
          message: 'A lint override of packages/kit names `src/gone.ts`, which matches no file there.',
          subject: 'packages/kit: src/gone.ts',
        },
        {
          entry: ENTRY,
          fix: 'Remove the pattern from the override, and the override where it names no other, or write the path its file moved to.',
          message: 'A lint override of packages/kit names `gone.ts`, which matches no file there.',
          subject: 'packages/kit: gone.ts',
        },
      ]);
    });
  });

  it.effect('judges an override several packages share by the files of them all, whether a configuration is a value or a function', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          type: 'module',
          workspaces: ['packages/*'],
        },
        'packages/first/package.json': {
          name: '@demo/first',
          type: 'module',
        },
        'packages/first/tests/first.test.ts': 'export {};\n',
        'packages/first/vite.config.ts': "import { SHARED } from '../../shared.ts';\n\nexport default { lint: { overrides: SHARED } };\n",
        'packages/second/package.json': {
          name: '@demo/second',
          type: 'module',
        },
        'packages/second/vite.config.ts': "import { SHARED } from '../../shared.ts';\n\nexport default ({ command }) => Promise.resolve(command === 'build' ? { lint: { overrides: [...SHARED] } } : {});\n",
        'shared.ts': SHARED,
      });

      const check = yield* builtCheck(LINT_OVERRIDES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: ENTRY,
          fix: 'Remove the pattern from the override, and the override where it names no other, or write the path its file moved to.',
          message: 'A lint override that 2 packages share (packages/first, packages/second) names `src/moved.ts`, which matches no file there.',
          subject: 'shared: src/moved.ts',
        },
      ]);
    });
  });

  it.effect.each([
    {
      config: '{ lint: undefined }',
      part: 'lint settings',
    },
    {
      config: '{ lint: { overrides: undefined } }',
      part: 'overrides',
    },
  ])('takes a configuration whose $part are undefined for one without overrides', ({ config }) => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: '@demo/kit',
        },
        'packages/kit/vite.config.ts': `export default ${config};\n`,
      });

      const check = yield* builtCheck(LINT_OVERRIDES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, []);
    });
  });

  it.effect('reports a configuration that cannot be loaded, whose overrides it cannot read, and checks the others', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/broken/package.json': {
          name: '@demo/broken',
        },
        'packages/broken/vite.config.ts': "throw new Error('no such plugin');\n",
        'packages/kit/package.json': {
          name: '@demo/kit',
        },
        'packages/kit/vite.config.ts': "export default { lint: { overrides: [{ files: ['src/gone.ts'], rules: {} }] } };\n",
      });

      const check = yield* builtCheck(LINT_OVERRIDES_CONSTRUCTOR);
      const run = yield* runCheck(check, root);

      const messages = Array.map(run.newViolations, ({ message }) => {
        return message;
      });

      assert.deepStrictEqual(messages, ['packages/broken/vite.config.ts could not be loaded, so its lint overrides are not checked: Error: no such plugin', 'A lint override of packages/kit names `src/gone.ts`, which matches no file there.']);
    });
  });
});
