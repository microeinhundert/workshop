import { describe } from '@effect/vitest';
import { Array } from 'effect';

import { noDiscardedFailureCause } from '#src/app/lint/no-discarded-failure-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * Handlers that read what was thrown and leave the value itself out of the failure they build, one report each.
 */
const LOSING_CODE = [
  'Effect.tryPromise({ catch: (cause) => Failed.make({ message: `cannot read: ${thrownText(cause)}` }), try: load });',
  'Effect.try({ catch: (cause) => new Failed({ message: thrownText(cause) }), try: load });',
  'Result.try({ catch(cause) { return Failed.make({ message: thrownText(cause) }); }, try: load });',
  'Effect.tryPromise({ catch: (thrown) => { if (isMissing(thrown)) { return Absent.make({ cause: thrown }); } return Failed.make({ message: thrownText(thrown) }); }, try: load });',
  'const failed = (text) => Failed.make({ message: text }); Effect.try({ catch: (cause) => failed(thrownText(cause)), try: load });',
  'const failed = (cause) => Failed.make({ message: thrownText(cause) }); Effect.try({ catch: failed, try: load });',
  'const endedWith = (doing) => (cause) => Failed.make({ message: `${doing}: ${thrownText(cause)}` }); Effect.try({ catch: endedWith("reading"), try: load });',
  'const endedWith = (doing) => { return (cause) => { return Cause.fail(Failed.make({ message: `${doing}: ${thrownText(cause)}` })); }; }; Effect.try({ catch: endedWith("reading"), try: load });',
];

describe('house/no-discarded-failure-cause', () => {
  describe('asks a failure built from what was thrown for the value itself', () => {
    ruleTester.run('house/no-discarded-failure-cause', noDiscardedFailureCause, {
      invalid: [
        ...Array.map(LOSING_CODE, (code) => {
          return {
            code,
            errors: [
              {
                messageId: 'lostCause',
              },
            ],
          };
        }),
        {
          code: 'Effect.tryPromise({\n  catch: (cause) => {\n    return Failed.make({ message: thrownText(cause) });\n  },\n  try: load,\n});',
          errors: [
            {
              line: 3,
              message:
                'This failure tells what was thrown and does not hold it, so its stack and the cause it wraps are lost. Give the failure the thrown value as its `cause`, declared with `ServerOnlyCause` of `@microeinhundert/effect-kit`, which never encodes it. Where the message is all there is to keep, say why in the comment that disables this rule here.',
            },
          ],
          name: 'the message whole, at the failure, where a disable comment has its place',
        },
      ],
      valid: [
        'Effect.tryPromise({ catch: (cause) => Failed.make({ cause, message: thrownText(cause) }), try: load });',
        'const failed = (cause, text) => Failed.make({ cause, message: text }); Effect.try({ catch: (cause) => failed(cause, thrownText(cause)), try: load });',
        'const endedWith = (doing) => (cause) => Failed.make({ cause, message: doing }); Effect.try({ catch: endedWith("reading"), try: load });',
        'Effect.tryPromise({ catch: (cause) => Failed.make({ ...fieldsOf(cause), message: "cannot read" }), try: load });',
        'Effect.tryPromise({ catch: thrownText, try: load });',
        'Effect.tryPromise({ catch: Cause.die, try: load });',
        'Effect.try({ catch: (cause) => Match.value(cause).pipe(Match.orElse(Function.constant("refused"))), try: load });',
        {
          code: 'effect.pipe(Effect.mapError((error) => Failed.make({ message: error.message })));',
          name: 'a typed failure, whose fields say what a caller needs',
        },
        {
          code: "import { toFailure } from './failures.ts'; Effect.tryPromise({ catch: toFailure, try: load }); Effect.tryPromise({ catch: (cause) => toFailure(cause), try: load });",
          name: 'a gap on purpose: a failure built by an imported function',
        },
        {
          code: "import { Outcome } from './outcome.ts'; Effect.tryPromise({ catch: (cause) => Outcome.make({ text: thrownText(cause) }), try: load });",
          name: 'a value that is no failure',
        },
      ],
    });
  });
});
