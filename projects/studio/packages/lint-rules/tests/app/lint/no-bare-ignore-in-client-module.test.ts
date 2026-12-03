import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { noBareIgnoreInClientModule } from '#src/app/lint/no-bare-ignore-in-client-module.ts';

/**
 * The diagnostic of a bare ignore.
 */
const ERROR = {
  messageId: 'bareIgnore',
};

/**
 * A module of a feature's `client/` folder, where the commands' helpers live.
 */
const CLIENT = 'src/features/generations/client/group-polls.ts';

/**
 * The import of the Effect module.
 */
const IMPORT = "import { Effect } from 'effect';\n";

ruleTester.run('studio/no-bare-ignore-in-client-module', noBareIgnoreInClientModule, {
  invalid: [
    {
      code: `${IMPORT}export const poll = (group) => client.GroupProgress(group).pipe(Effect.ignore);`,
      errors: [ERROR],
      filename: CLIENT,
      name: 'a piped Effect.ignore',
    },
    {
      code: `${IMPORT}export const poll = (group) => Effect.ignore(client.GroupProgress(group));`,
      errors: [ERROR],
      filename: CLIENT,
      name: 'a called Effect.ignore',
    },
    {
      code: `${IMPORT}export const poll = (group) => client.GroupProgress(group).pipe(Effect.ignoreCause);`,
      errors: [ERROR],
      filename: CLIENT,
      name: 'Effect.ignoreCause',
    },
    {
      code: "import { ignore } from 'effect/Effect';\nexport const poll = (effect) => effect.pipe(ignore);",
      errors: [ERROR],
      filename: CLIENT,
      name: 'a named import',
    },
    {
      code: `${IMPORT}export const poll = (effect) => effect.pipe(Effect.ignore({ log: true }));`,
      errors: [ERROR],
      filename: 'C:\\site\\src\\features\\results\\client\\result-queries.ts',
      name: 'a Windows path',
    },
  ],
  valid: [
    {
      code: `${IMPORT}export const warmUp = (effect) => effect.pipe(Effect.ignore);`,
      filename: 'src/features/generations/lib/warm-up.ts',
      name: 'a module outside a client folder',
    },
    {
      code: `${IMPORT}export const poll = (effect) => effect.pipe(Effect.ignore);`,
      filename: 'src/features/generations/clients/poll.ts',
      name: 'a folder merely starting with client',
    },
    {
      code: "import { ignoreLogged } from '#src/shared/lib/logged-failures.ts';\nimport { Effect } from 'effect';\nexport const poll = (effect) => effect.pipe(ignoreLogged(Effect.logWarning('poll_failed')));",
      filename: CLIENT,
      name: 'ignoreLogged',
    },
    {
      code: 'const Effect = { ignore: (effect) => effect };\nexport const poll = (effect) => Effect.ignore(effect);',
      filename: CLIENT,
      name: 'an Effect that is not the package',
    },
  ],
});
