import { Array } from 'effect';

import { taggedErrorReasonUnion } from '#src/app/lint/tagged-error-reason-union.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The code the rule rejects, one report each.
 */
const INVALID_CODE = [
  'class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.Literals(["Rejected", "TimedOut"]) }) {}',
  'class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.Literal("Rejected") }) {}',
  'class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.optional(Schema.Literals(["Rejected"])) }) {}',
  'class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.optionalKey(Schema.Literal("Rejected")) }) {}',
  'const Reason = Schema.Literals(["Rejected"]); class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.optional(Reason) }) {}',
  'class Failed extends Schema.TaggedError<Failed>()("Failed", { ...FIELDS, reason: Schema.Literals(["Rejected"]) }) {}',
  'class Failed extends Schema.TaggedError<Failed>()("Failed", { "reason": Schema.Literals(["Rejected"]) }) {}',
  'const Reason = Schema.Literals(["Rejected", "TimedOut"]); class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Reason }) {}',
  "import { Schema as S } from 'effect'; class Failed extends S.TaggedError<Failed>()('Failed', { reason: S.Literals(['Rejected']) }) {}",
];

ruleTester.run('house/tagged-error-reason-union', taggedErrorReasonUnion, {
  invalid: Array.map(INVALID_CODE, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'literalReason',
        },
      ],
    };
  }),
  valid: [
    'class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.optional(Schema.Union([Rejected, TimedOut])) }) {}',
    'class Failed extends Schema.TaggedError<Failed>()("Failed", { kind: Schema.optionalKey(Schema.Literals(["Rejected"])) }) {}',
    'class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Schema.Union([Rejected, TimedOut]) }) {}',
    'class Failed extends Schema.TaggedError<Failed>()("Failed", { kind: Schema.Literals(["Rejected", "TimedOut"]) }) {}',
    'class Failed extends Schema.TaggedError<Failed>()("Failed", {}) {}',
    'const Reason = Schema.Union([Rejected, TimedOut]); class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Reason }) {}',
    'const Struct = Schema.Struct({ reason: Schema.Literals(["Rejected"]) });',
    'const Reason = loadReason(); class Failed extends Schema.TaggedError<Failed>()("Failed", { reason: Reason }) {}',
    "import { Schema } from './local'; class Failed extends Schema.TaggedError<Failed>()('Failed', { reason: Schema.Literals(['Rejected']) }) {}",
  ],
});
