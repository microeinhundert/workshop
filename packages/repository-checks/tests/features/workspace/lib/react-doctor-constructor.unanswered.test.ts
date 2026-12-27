import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect } from 'effect';

import { REACT_DOCTOR_CONSTRUCTOR } from '#src/features/workspace/lib/react-doctor-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';
import { answering, messagesOf, REPOSITORY } from '#tests/helpers/react-repositories.ts';

/**
 * The id every Violation of the Check carries.
 */
const ENTRY = CheckIdSchema.make('react-doctor');

/**
 * How to fix a run whose answer is not whole.
 */
const UNANSWERED_FIX = 'Install the workspace (`npm ci` at the repository root), then make `npm run react-doctor -- --project <folder>` run without a warning.';

layer(NodeServices.layer)('What React Doctor leaves unanswered', (it) => {
  it.effect.each([
    {
      message: 'React Doctor did not check all of projects/demo/apps/site: it left out `lint:partial` (2 files timed out).',
      project: {
        analyzedFiles: [],
        diagnostics: [],
        directory: 'projects/demo/apps/site',
        skippedCheckReasons: {
          'lint:partial': '2 files timed out',
        },
        skippedChecks: [],
      },
      what: 'a pass it left out',
    },
    {
      message: 'React Doctor did not check all of projects/demo/apps/site: it left out `dead-code` (it gives no reason).',
      project: {
        analyzedFiles: [],
        diagnostics: [],
        directory: 'projects/demo/apps/site',
        skippedChecks: ['dead-code'],
      },
      what: 'a pass it left out without a reason',
    },
    {
      message: 'React Doctor did not check all of projects/demo/apps/site: its report does not hold the workspace.',
      project: {
        analyzedFiles: [],
        diagnostics: [],
        directory: 'projects/demo/apps/other',
        skippedChecks: [],
      },
      what: 'a workspace it left out',
    },
  ])('reports $what', ({ message, project }) => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(REACT_DOCTOR_CONSTRUCTOR, answering(project));

      assert.deepStrictEqual(violations, [
        {
          entry: ENTRY,
          fix: UNANSWERED_FIX,
          message,
          subject: 'projects/demo/apps/site',
        },
      ]);
    });
  });

  it.effect('reports the modules of a workspace that React Doctor did not read', () => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf({
        ...answering({
          analyzedFiles: ['src/a.tsx'],
          diagnostics: [],
          directory: 'projects/demo/apps/site',
          skippedChecks: [],
        }),
        'projects/demo/apps/site/readme.md': 'No module.\n',
        'projects/demo/apps/site/src/a.tsx': 'export {};\n',
        'projects/demo/apps/site/src/b.tsx': 'export {};\n',
        'projects/demo/apps/site/src/c.ts': 'export {};\n',
        'projects/demo/apps/site/src/d.ts': 'export {};\n',
        'projects/demo/apps/site/src/e.js': 'export {};\n',
      });

      assert.deepStrictEqual(messages, ['React Doctor did not check all of projects/demo/apps/site: it did not read 4 of its modules (src/b.tsx, src/c.ts, src/d.ts, …).']);
    });
  });

  it.effect.each([
    {
      files: answering(
        {
          analyzedFiles: [],
          diagnostics: [],
          directory: 'projects/demo/apps/site',
          skippedChecks: [],
        },
        'console.error(\'[react-doctor] config field "rules.react-doctor/gone" is not a known bundled rule\');',
      ),
      message: /^React Doctor ended with exit code 0 and said: \[react-doctor\] config field "rules\.react-doctor\/gone" is not a known bundled rule$/u,
      what: 'a warning on standard error, such as of a rule it does not know',
    },
    {
      files: answering(
        {
          analyzedFiles: [],
          diagnostics: [],
          directory: 'projects/demo/apps/site',
          skippedChecks: [],
        },
        'process.exitCode = 1;',
      ),
      message: /^React Doctor ended with exit code 1 and said: \{"ok":true/u,
      what: 'a run that failed',
    },
    {
      files: {
        ...answering({}),
        'node_modules/react-doctor/bin/react-doctor.js': "console.log('Scanned');\n",
      },
      message: /^React Doctor gave no report that can be read: /u,
      what: 'a report that is none',
    },
    {
      files: {
        ...REPOSITORY,
        'doctor.config.ts': "throw new Error('no such rule');\n",
      },
      message: /^doctor\.config\.ts cannot be used: Error: no such rule$/u,
      what: 'a configuration that does not load, which React Doctor passes over',
    },
    {
      files: {
        ...REPOSITORY,
        'projects/demo/apps/site/doctor.config.ts': "throw new Error('no such rule');\n",
      },
      message: /^projects\/demo\/apps\/site\/doctor\.config\.ts cannot be used: Error: no such rule$/u,
      what: "a workspace's configuration that does not load",
    },
    {
      files: {
        ...REPOSITORY,
        'doctor.config.ts': 'export default { lint: false };\n',
      },
      message: /^doctor\.config\.ts cannot be used: [^]*lint/u,
      what: 'a configuration that turns a whole pass off',
    },
  ])('reports $what', ({ files, message }) => {
    return Effect.gen(function* () {
      const messages = yield* messagesOf(files);

      assert.lengthOf(messages, 1);
      assert.match(Array.join(messages, ''), message);
    });
  });
});
