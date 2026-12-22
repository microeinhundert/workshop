import { assert, describe, it } from '@effect/vitest';
import { Effect, Result, Schema } from 'effect';

import { causeProblem } from '#src/shared/model/cause-problem.ts';
import { CallRefused, ServiceRefused } from '#tests/helpers/stand-in-failures.ts';

describe('Cause problem', () => {
  it('names an error by its name and message', () => {
    assert.strictEqual(causeProblem(new RangeError('out of range')), 'RangeError: out of range');
  });

  it('names a tagged failure by its tag and message, then its own fields the message does not already say', () => {
    const failure = CallRefused.make({
      kind: 'auth',
      message: 'jira issue_get: the token has expired',
      operation: 'issue_get',
      service: 'jira',
    });

    assert.strictEqual(causeProblem(failure), 'CallRefused: jira issue_get: the token has expired (kind=auth)');
  });

  it('formats a field that is not text', () => {
    const failure = ServiceRefused.make({
      message: 'refused',
      status: 503,
    });

    assert.strictEqual(causeProblem(failure), 'ServiceRefused: refused (status=503)');
  });

  it("names the defect a Schema's call threw behind an error that says nothing of it", () => {
    const wrapped = Result.try(() => {
      return Schema.is(
        Schema.String.pipe(
          Schema.check(
            Schema.makeFilter(() => {
              return Effect.runSync(Effect.die(new TypeError('left is not a function')));
            }),
          ),
        ),
      )('a');
    });

    assert.deepStrictEqual(Result.mapError(wrapped, causeProblem), Result.fail('Error: Type guard adapter can only return false for schema issues (cause=TypeError: left is not a function)'));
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
