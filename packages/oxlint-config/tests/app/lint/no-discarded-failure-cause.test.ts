import { Array } from 'effect';

import { noDiscardedFailureCause } from '#src/app/lint/no-discarded-failure-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The code the rule rejects, one report each.
 */
const INVALID_CODE = [
  'effect.pipe(Effect.mapError(() => Failed.make({ reason })));',
  'effect.pipe(Effect.mapError(() => new Failed({ reason })));',
  'effect.pipe(Effect.mapError(function () { return Failed.make({ reason }); }));',
  'effect.pipe(Effect.mapError(() => { return Failed.make({ reason }); }));',
  'effect.pipe(Effect.catch(() => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchTag("NotFound", () => Effect.fail(new Failed({ reason }))));',
  'effect.pipe(Effect.catchTags({ NotFound: () => Effect.fail(Failed.make({ reason })) }));',
  'effect.pipe(Effect.mapBoth({ onFailure: () => Failed.make({ reason }), onSuccess: (value) => value }));',
  'Effect.mapError(effect, () => Failed.make({ reason }));',
  "import { Effect as Fx } from 'effect'; effect.pipe(Fx.mapError(() => Failed.make({ reason })));",
];

ruleTester.run('no-discarded-failure-cause', noDiscardedFailureCause, {
  invalid: Array.map(INVALID_CODE, (code) => {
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
    'effect.pipe(Effect.mapError((cause) => Failed.make({ cause })));',
    'effect.pipe(Effect.mapError((cause) => new Failed({ cause })));',
    'effect.pipe(Effect.catch((cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.catchTag("NotFound", () => Effect.succeed(Fallback.make({ value }))));',
    'effect.pipe(Effect.catch(() => Effect.succeed(Option.none())));',
    'effect.pipe(Effect.mapError(() => failure));',
    'effect.pipe(Effect.mapError(() => Failed.make(reason)));',
    'effect.pipe(Effect.mapError(() => build(() => Failed.make({ reason }))));',
    'effect.pipe(Effect.mapBoth({ onFailure: (cause) => Failed.make({ cause }), onSuccess: () => Done.make({ value }) }));',
    'effect.pipe(Effect.catchTags({ NotFound: (cause) => Effect.fail(Failed.make({ cause })) }));',
    'effect.pipe(Effect.map(() => Done.make({ value })));',
    'effect.pipe(Effect.flatMap(() => Effect.fail(Failed.make({ reason }))));',
    "import { Effect } from './local'; effect.pipe(Effect.mapError(() => Failed.make({ reason })));",
  ],
});
