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
  'Effect.try({ catch: (cause) => isMissing(cause) ? Absent.make({ path }) : Failed.make({ cause }), try: load });',
  'Effect.try({ catch: (cause) => known(cause) ?? Failed.make({ message: thrownText(cause) }), try: load });',
  'Effect.try({ catch: (cause) => Cause.fail(isMissing(cause) ? Failed.make({ cause }) : Failed.make({ message: thrownText(cause) })), try: load });',
  'const failed = (cause) => { return isMissing(cause) ? Absent.make({ cause }) : Failed.make({ message: thrownText(cause) }); }; Effect.try({ catch: (cause) => failed(cause), try: load });',
  'Effect.try({ catch: (cause) => Failed.make({ reason: Refused.make({ message: thrownText(cause) }) }), try: load });',
  'Effect.try({ catch: (cause) => Failed.make({ reason: isMissing(cause) ? Absent.make({ path }) : Refused.make({ cause }) }), try: load });',
  "const Failed = Schema.TaggedError()('Failed', { message: Schema.String }); Effect.try({ catch: (cause) => Failed.make({ message: thrownText(cause) }), try: load });",
];

/**
 * Handlers that leave what was thrown out of a failure of Effect's own platform, one report each.
 */
const LOSING_PLATFORM_CODE = [
  "Effect.try({ catch: (cause) => PlatformError.badArgument({ description: thrownText(cause), method: 'load', module: 'Site' }), try: load });",
  "Effect.try({ catch: (cause) => new PlatformError.SystemError({ _tag: 'Unknown', description: thrownText(cause), method: 'load', module: 'Site' }), try: load });",
  "const failed = (cause) => PlatformError.systemError({ _tag: 'Unknown', description: thrownText(cause), method: 'load', module: 'Site' }); Effect.try({ catch: (cause) => failed(cause), try: load });",
  "const failed = (cause) => PlatformError.systemError({ _tag: 'Unknown', description: thrownText(cause), method: 'load', module: 'Site' }); Effect.try({ catch: failed, try: load });",
];

/**
 * Handlers of a failure that holds what was thrown in the reason it names, itself or whichever reason it is.
 */
const HELD_BY_REASON = [
  'Effect.try({ catch: (cause) => Failed.make({ reason: Refused.make({ cause }) }), try: load });',
  'Effect.try({ catch: (cause) => new Failed({ reason: new Refused({ cause }) }), try: load });',
  "Effect.try({ catch: (cause) => Failed.make({ reason: PlatformError.systemError({ _tag: 'Unknown', cause, method: 'load', module: 'Site' }) }), try: load });",
  'Effect.try({ catch: (cause) => Failed.make({ reason: isMissing(cause) ? Absent.make({ cause }) : Refused.make({ cause }) }), try: load });',
];

/**
 * Handlers of `Result.try` that give a value of a plain Schema of the file, which is no failure.
 */
const GIVEN_AS_VALUE = Array.map(
  [
    'Schema.Struct({ text: Schema.String })',
    "Schema.Struct({ text: Schema.String }).annotate({ title: 'Outcome' })",
    "Schema.Struct({ text: Schema.String }).pipe(Schema.brand('Outcome'))",
    "pipe(Schema.Struct({ text: Schema.String }), Schema.brand('Outcome'))",
  ],
  (schema) => {
    return `const Outcome = ${schema}; Result.try({ catch: (cause) => Outcome.make({ text: thrownText(cause) }), try: load });`;
  },
);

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
        ...Array.map(LOSING_PLATFORM_CODE, (code) => {
          return {
            code,
            errors: [
              {
                messageId: 'lostPlatformCause',
              },
            ],
          };
        }),
        {
          code: "Effect.try({ catch: (cause) => PlatformError.systemError({ _tag: 'Unknown', description: thrownText(cause), method: 'load', module: 'Site' }), try: load });",
          errors: [
            {
              message:
                'This failure does not hold what was thrown, so its stack and the cause it wraps are lost. Pass the thrown value as the `cause` the constructor of a `PlatformError` takes. Where there is nothing to keep, as in a failure that is one of the outcomes the caller expects or whose message says it all, say so in the comment that disables this rule here.',
            },
          ],
          name: 'a failure of the platform, whose cause is an option of its constructor and no field to declare, with the message whole',
        },
        {
          code: "Effect.try({ catch: (cause) => isMissing(cause) ? Absent.make({ path }) : PlatformError.systemError({ _tag: 'Unknown', method: 'load', module: 'Site' }), try: load });",
          errors: [
            {
              messageId: 'lostCause',
            },
            {
              messageId: 'lostPlatformCause',
            },
          ],
          name: 'each branch in the words of its own failure',
        },
        {
          code: 'Effect.tryPromise({\n  catch: (thrown) => {\n    if (isMissing(thrown)) {\n      return Absent.make({ path });\n    }\n\n    return Failed.make({ cause: thrown });\n  },\n  try: load,\n});',
          errors: [
            {
              line: 4,
              message:
                'This failure does not hold what was thrown, so its stack and the cause it wraps are lost. Give the failure the thrown value as its `cause`, declared with `ServerOnlyCause` of `@microeinhundert/effect-kit`, which never encodes it. Where there is nothing to keep, as in a failure that is one of the outcomes the caller expects or whose message says it all, say so in the comment that disables this rule here.',
            },
          ],
          name: 'the message whole, at the failure of an error the handler knows, where a disable comment has its place',
        },
        {
          code: 'Effect.try({ catch: (cause) => isMissing(cause) ? Absent.make({ path }) : Failed.make({ message: thrownText(cause) }), try: load });',
          errors: [
            {
              column: 50,
              messageId: 'lostCause',
            },
            {
              column: 74,
              messageId: 'lostCause',
            },
          ],
          name: 'each branch that builds such a failure',
        },
      ],
      valid: [
        ...HELD_BY_REASON,
        ...GIVEN_AS_VALUE,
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
