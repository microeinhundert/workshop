import { assert, describe, it } from '@effect/vitest';

import { noEncodedFailureCause } from '#src/app/lint/no-encoded-failure-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'encodedCause',
};

/**
 * The diagnostic each rejected text cause reports.
 */
const TEXT_ERROR = {
  messageId: 'textCause',
};

describe('house/no-encoded-failure-cause', () => {
  it('names the import of ServerOnlyCause inside @microeinhundert/effect-kit, which reaches it by its #src path', () => {
    assert.include(messageOf(noEncodedFailureCause, 'encodedCause'), 'inside `@microeinhundert/effect-kit` itself, import it from `#src/shared/lib/server-only-cause.ts`');
  });

  ruleTester.run('house/no-encoded-failure-cause', noEncodedFailureCause, {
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
      {
        code: 'const FIELDS = { cause: Schema.ErrorInstance() };',
        errors: [ERROR],
        name: 'an error instance',
      },
      {
        code: 'const FIELDS = { cause: Schema.Json };',
        errors: [ERROR],
        name: 'a JSON value',
      },
      {
        code: 'const FIELDS = { cause: Schema.MutableJson };',
        errors: [ERROR],
        name: 'a mutable JSON value',
      },
      {
        code: 'const FIELDS = { cause: Schema.NullOr(Schema.Defect()) };',
        errors: [ERROR],
        name: 'a nullable cause',
      },
      {
        code: 'const FIELDS = { cause: Schema.UndefinedOr(Schema.Defect()) };',
        errors: [ERROR],
        name: 'a cause that may be undefined',
      },
      {
        code: 'const FIELDS = { cause: Schema.Union([Schema.String, Schema.Unknown]) };',
        errors: [ERROR],
        name: 'a union with an unknown member',
      },
      {
        code: 'const FIELDS = { cause: Schema.Unknown.pipe(Schema.optionalKey) };',
        errors: [ERROR],
        name: 'a schema with pipe steps',
      },
      {
        code: 'const FIELDS = { cause: pipe(Schema.Any, Schema.optionalKey) };',
        errors: [ERROR],
        name: 'a schema in a pipe function',
      },
      {
        code: 'const failure = Failed.make({ cause: `exit code`, message });',
        errors: [TEXT_ERROR],
        name: 'a template literal cause of make',
      },
      {
        code: "const failure = LintRunFailed.make({ cause: 'exit code 2', message });",
        errors: [TEXT_ERROR],
        name: 'a string cause of make',
      },
      {
        code: "const failure = new Failed({ cause: 'gone', message });",
        errors: [TEXT_ERROR],
        name: 'a string cause of new',
      },
      {
        code: "const failure = new Failed({ 'cause': `gone`, message });",
        errors: [TEXT_ERROR],
        name: 'a quoted key with a template literal',
      },
    ],
    valid: [
      'const failure = Failed.make({ cause: error, message: `exit code` });',
      'const failure = Failed.make({ cause: wrapped(`exit code`), message });',
      'const failure = Failed.make({ cause: new Error(`exit code`), message });',
      "const record = { cause: 'text' };",
      "const failure = build({ cause: 'text' });",
      "class Failed extends Schema.TaggedError<Failed>()('Failed', { ...FAILURE_FIELDS }) {}",
      'const FIELDS = { cause: ServerOnlyCause, message: Schema.String };',
      'const failure = new Failed({ cause: Schema.decodeUnknownSync(Schema.Unknown)(input) });',
      'const failure = Failed.make({ cause: Schema.decodeUnknownOption(Schema.Struct({ detail: Schema.Any }))(input) });',
      'const failure = OperationError.make({ cause, message });',
      'const FIELDS = { cause: Schema.NullOr(ServerOnlyCause) };',
      'const failure = Failed.make({ cause: Schema.is(Schema.Unknown)(input) });',
      'const failure = Failed.make({ cause: Schema.asserts(Schema.Json, input) });',
      'const FIELDS = { cause: Schema.Union([Schema.String, Schema.Number]) };',
      'const failure = Failed.make({ cause: Schema.decodeUnknownSync(Schema.NullOr(Schema.Unknown))(input) });',
      'const Reported = Schema.Struct({ defect: Schema.Defect() });',
      'const Loose = Schema.Struct({ payload: Schema.Unknown });',
      'const Loose = Schema.Struct({ cause: Schema.String, details: Schema.Any });',
    ],
  });
});
