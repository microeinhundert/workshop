import { noEncodedFailureCause } from '#src/app/lint/no-encoded-failure-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'encodedCause',
};

ruleTester.run('studio/no-encoded-failure-cause', noEncodedFailureCause, {
  invalid: [
    {
      code: "import { Schema as S } from 'effect'; const FIELDS = { cause: S.Defect(), message: S.String };",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: 'const FIELDS = { cause: Schema.Defect(), message: Schema.String };',
      errors: [ERROR],
    },
    {
      code: 'const FIELDS = { cause: Schema.optionalKey(Schema.Defect()), message: Schema.String };',
      errors: [ERROR],
    },
    {
      code: "class Failed extends Schema.TaggedError<Failed>()('Failed', { cause: Schema.optional(Schema.Defect({ excludeCause: true })) }) {}",
      errors: [ERROR],
    },
    {
      code: 'const FIELDS = { cause: Schema.Unknown, message: Schema.String };',
      errors: [ERROR],
    },
    {
      code: 'const FIELDS = { cause: Schema.optionalKey(Schema.Unknown) };',
      errors: [ERROR],
    },
    {
      code: 'const FIELDS = { cause: Schema.Any };',
      errors: [ERROR],
    },
    {
      code: 'const FIELDS = { cause: Schema.optional(Schema.optionalKey(Schema.Unknown)) };',
      errors: [ERROR],
      name: 'nested optional wrappers',
    },
    {
      code: "const FIELDS = { 'cause': Schema.Defect() };",
      errors: [ERROR],
    },
  ],
  valid: [
    "class Failed extends Schema.TaggedError<Failed>()('Failed', { ...FAILURE_FIELDS }) {}",
    'const FIELDS = { cause: ServerOnlyCause, message: Schema.String };',
    'const failure = new Failed({ cause: Schema.decodeUnknownSync(Schema.Unknown)(input) });',
    'const failure = Failed.make({ cause: Schema.decodeUnknownOption(Schema.Struct({ detail: Schema.Any }))(input) });',
    'const failure = OperationError.make({ cause, message });',
    'const Reported = Schema.Struct({ defect: Schema.Defect() });',
    'const Loose = Schema.Struct({ payload: Schema.Unknown });',
    'const Loose = Schema.Struct({ cause: Schema.String, details: Schema.Any });',
  ],
});
