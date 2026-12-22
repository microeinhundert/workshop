import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect, PlatformError, Result, Schema, SchemaParser } from 'effect';

import { causeProblem } from '#src/shared/model/cause-problem.ts';
import { CallRefused, CallStopped, ServiceRefused, StepFailed } from '#tests/helpers/stand-in-failures.ts';

/**
 * A value with a count at a place an issue names.
 */
const NamedCount = Schema.Struct({
  count: Schema.Finite,
});

/**
 * A failure with a field of its own, stopped by the given cause.
 */
const stoppedBy = (cause: unknown) => {
  return CallStopped.make({
    cause,
    message: 'the call stopped',
    status: 503,
  });
};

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

  it('names a held defect before the own fields of a failure', () => {
    assert.strictEqual(causeProblem(stoppedBy(Cause.die(new TypeError('left is not a function')))), 'CallStopped: the call stopped (cause=TypeError: left is not a function, status=503)');
  });

  it('formats a held defect that is no error', () => {
    assert.strictEqual(causeProblem(stoppedBy(Cause.die('no left side'))), 'CallStopped: the call stopped (cause="no left side", status=503)');
  });

  it.effect('names every held defect, a failure Effect made one of before what threw', () => {
    return Effect.gen(function* () {
      const failure = StepFailed.make({
        message: 'a refusal',
      });

      const refused = yield* Effect.fail(failure).pipe(Effect.ensuring(Effect.die(new TypeError('left is not a function'))), Effect.sandbox, Effect.flip);

      assert.strictEqual(causeProblem(stoppedBy(refused)), 'CallStopped: the call stopped (cause=StepFailed: a refusal, cause=TypeError: left is not a function, status=503)');
    });
  });

  it.effect("tells a Schema's issue by what was expected and where, not by the Schema's tree", () => {
    return Effect.gen(function* () {
      const issue = yield* Effect.flip(
        SchemaParser.decodeUnknownEffect(NamedCount)({
          count: '1',
        }),
      );

      const invalid = Result.try(() => {
        return Schema.NonEmptyString.make('');
      });

      assert.strictEqual(causeProblem(stoppedBy(Cause.die(issue))), 'CallStopped: the call stopped (cause=Expected number at ["count"], status=503)');
      assert.deepStrictEqual(Result.mapError(invalid, causeProblem), Result.fail('Error: Schema validation failed (cause=Expected a value with a length of at least 1)'));
    });
  });

  it.effect("cuts a Schema's issue that names many places", () => {
    return Effect.gen(function* () {
      const issue = yield* Effect.flip(
        SchemaParser.decodeUnknownEffect(Schema.Array(Schema.Finite))(Array.replicate('1', 100), {
          errors: 'all',
        }),
      );

      const told = causeProblem(stoppedBy(Cause.die(issue)));

      assert.match(told, /^CallStopped: the call stopped \(cause=Expected number at \[0\] .*…, status=503\)$/u);
      assert.isBelow(told.length, 400);
    });
  });

  it('leaves out a cause that is no defect: the error a system failure has, or a failure', () => {
    const notFound = PlatformError.systemError({
      _tag: 'NotFound',
      cause: new Error('ENOENT: no such file'),
      method: 'open',
      module: 'FileSystem',
      pathOrDescriptor: '/config',
    });

    assert.notInclude(causeProblem(notFound), 'cause=');
    assert.include(causeProblem(notFound), 'PlatformError: NotFound: FileSystem.open (/config)');
    assert.strictEqual(causeProblem(stoppedBy(Cause.fail(new Error('a refusal')))), 'CallStopped: the call stopped (status=503)');
    assert.strictEqual(causeProblem(stoppedBy(new Error('a socket closed'))), 'CallStopped: the call stopped (status=503)');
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
