import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { repositoryRoot } from '@microeinhundert/workspaces';
import { Effect, Path } from 'effect';

import { REACT_DOCTOR_CONSTRUCTOR } from '#src/features/workspace/lib/react-doctor-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';
import { answering, messagesOf, REPOSITORY } from '#tests/helpers/react-repositories.ts';

/**
 * The id every Violation of the Check carries.
 */
const ENTRY = CheckIdSchema.make('react-doctor');

/**
 * How long the one case may take that runs React Doctor itself, which waits for a core on a busy machine.
 */
const RUN_TIMEOUT = 120_000;

layer(NodeServices.layer)('React Doctor', (it) => {
  it.effect(
    'reports what React Doctor finds in a workspace with React code, a warning too, and leaves one without alone',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const repository = yield* repositoryRoot(import.meta.dirname);

        const root = yield* temporaryRepository(
          {
            ...REPOSITORY,
            'doctor.config.ts': "export default { rules: { 'react-doctor/anchor-is-valid': 'warn' }, supplyChain: { enabled: false } };\n",
            'packages/plain/package.json': {
              name: '@demo/plain',
            },
            'projects/demo/apps/site/src/again.tsx': unindent`
            export const Again = () => {
              return <a href="">Again</a>;
            };
          `,
          },
          {
            links: {
              'node_modules/react-doctor': path.join(repository, 'node_modules/react-doctor'),
            },
          },
        );

        const check = yield* builtCheck(REACT_DOCTOR_CONSTRUCTOR);
        const run = yield* runCheck(check, root);

        assert.deepStrictEqual(run.newViolations, [
          {
            entry: ENTRY,
            fix: 'Give links a real destination. Use `<button>` for in-page actions.',
            message: "projects/demo/apps/site/src/again.tsx:2: Keyboard users can't reach this link because its `href` goes nowhere (`#`, `javascript:`, or empty), so point it at a real destination. (react-doctor/anchor-is-valid)",
            subject: 'projects/demo/apps/site/src/again.tsx: react-doctor/anchor-is-valid',
          },
        ]);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect('takes a workspace that holds JSX for one with React code, whatever its manifest names', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        ...answering({
          analyzedFiles: ['src/plain.tsx'],
          diagnostics: [
            {
              filePath: 'package.json',
              help: '',
              line: 0,
              message: 'React is missing.',
              plugin: 'react-doctor',
              rule: 'undeclared-react',
            },
          ],
          directory: 'packages/plain',
          skippedChecks: [],
        }),
        'packages/plain/package.json': {
          name: '@demo/plain',
        },
        'packages/plain/src/plain.tsx': 'export const Plain = () => <p />;\n',
        'projects/demo/apps/site/package.json': {
          name: '@demo/site',
        },
      });

      assert.deepStrictEqual(messages, ['packages/plain/package.json: React is missing. (react-doctor/undeclared-react)']);
    });
  });

  it.effect('does not run where no workspace holds React code', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/plain/package.json': {
          name: '@demo/plain',
        },
      });

      assert.deepStrictEqual(messages, []);
    });
  });
});
