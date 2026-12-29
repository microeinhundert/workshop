import { Array } from 'effect';

import { noDiscardedFailureCause } from '#src/app/lint/no-discarded-failure-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * Handlers made by a function of the file that read no parameter and build a new failure, one report each.
 */
const MADE_HANDLERS = [
  'const unread = (what) => () => Failed.make({ reason: what }); Effect.mapError(effect, unread("manifest"));',
  'const unread = (what) => { return () => Failed.make({ reason: what }); }; effect.pipe(Effect.mapError(unread("manifest")));',
  'function unread(what) { return (_cause) => Effect.fail(new Failed({ reason: what })); } effect.pipe(Effect.catch(unread("manifest")));',
  'const unread = (what) => Function.constant(Failed.make({ reason: what })); effect.pipe(Effect.mapError(unread("manifest")));',
  'const unread = (what) => () => Failed.make({ reason: what }); Effect.tryPromise({ try: () => fetch(url), catch: unread("manifest") });',
  'const unread = (what) => () => Effect.fail(Failed.make({ reason: what })); effect.pipe(Effect.catchTags({ NotFound: unread("manifest") }));',
  'const refusal = () => Failed.make({ reason }); const unread = (what) => refusal; effect.pipe(Effect.mapError(unread("manifest")));',
  'const unread = (what) => (isKnown ? (cause) => Failed.make({ cause }) : () => Failed.make({ reason: what })); effect.pipe(Effect.mapError(unread("manifest")));',
];

// The handlers a function of the file makes: `Effect.mapError(effect, unread('…'))`.
ruleTester.run('house/no-discarded-failure-cause', noDiscardedFailureCause, {
  invalid: Array.map(MADE_HANDLERS, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'discardedCause',
        },
      ],
    };
  }),
  valid: [
    'const unread = (what) => (cause) => Failed.make({ cause, reason: what }); effect.pipe(Effect.mapError(unread("manifest")));',
    'const fallback = (root) => () => Effect.succeed(root); effect.pipe(Effect.catch(fallback(root)));',
    'const absent = (what) => () => Failed.make({ reason: what }); effect.pipe(Effect.catchTag("NoSuchElementError", absent("manifest")));',
    {
      code: "import { unread } from './failures.ts'; effect.pipe(Effect.mapError(unread('manifest')));",
      name: 'a gap on purpose: a handler made by an imported function',
    },
    {
      code: 'const unread = (what) => () => Failed.make({ reason: what }); const reader = (what) => unread(what); effect.pipe(Effect.mapError(reader("manifest")));',
      name: 'a gap on purpose: a handler made by a second function of the file, since only one call is followed',
    },
  ],
});
