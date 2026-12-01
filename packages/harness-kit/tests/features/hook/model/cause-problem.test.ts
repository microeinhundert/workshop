import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { causeProblem } from '#src/features/hook/model/cause-problem.ts';
import { callFailureFields, ExternalRefused } from '#src/shared/model/protocol-failures.ts';

/**
 * A stand-in failure with a field that is not text.
 */
class ServiceRefused extends Schema.TaggedError<
  ServiceRefused,
  {
    readonly brand: unique symbol;
  }
>()('ServiceRefused', {
  message: Schema.String,
  status: Schema.Finite,
}) {}

describe('Cause problem', () => {
  it('names an error by its name and message', () => {
    assert.strictEqual(causeProblem(new RangeError('out of range')), 'RangeError: out of range');
  });

  it('names a tagged failure by its tag and message, then its own fields the message does not already say', () => {
    const failure = ExternalRefused.make({
      ...callFailureFields('jira', 'issue_get', 'the token has expired'),
      kind: 'auth',
    });

    assert.strictEqual(causeProblem(failure), 'ExternalRefused: jira issue_get: the token has expired (kind=auth)');
  });

  it('formats a field that is not text', () => {
    const failure = ServiceRefused.make({
      message: 'refused',
      status: 503,
    });

    assert.strictEqual(causeProblem(failure), 'ServiceRefused: refused (status=503)');
  });

  it('formats a value that is not an error', () => {
    assert.strictEqual(
      causeProblem({
        status: 503,
      }),
      '{"status":503}',
    );
  });
});
