import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect, pipe, PlatformError, Result, Schema, SchemaParser, String } from 'effect';

import { causeProblem } from '#src/shared/model/cause-problem.ts';
import { CallRefused, CallStopped, ServiceRefused, StepFailed } from '#tests/helpers/stand-in-failures.ts';

/**
 * What the system said of a call, where it said something.
 */
interface SystemCause {
  readonly cause?: Error;
}

/**
 * The failure of a file the system does not find.
 */
const notFound = (cause: SystemCause) => {
  return PlatformError.systemError({
    _tag: 'NotFound',
    method: 'open',
    module: 'FileSystem',
    pathOrDescriptor: '/config',
    ...cause,
  });
};

/**
 * The failure of a path no file system takes.
 */
const nulByte = (cause: SystemCause) => {
  return PlatformError.badArgument({
    description: 'a NUL byte in the path',
    method: 'open',
    module: 'FileSystem',
    ...cause,
  });
};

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

  it('names a defect once that a cause holds twice, and counts those past the fifth', () => {
    const [twice, seven] = Array.map([Array.replicate('no left side', 2), Array.makeBy(7, String.String)], (defects) => {
      return causeProblem(stoppedBy(Cause.fromReasons(Array.map(defects, Cause.makeDieReason))));
    });

    assert.strictEqual(twice, 'CallStopped: the call stopped (cause="no left side", status=503)');
    assert.strictEqual(seven, 'CallStopped: the call stopped (cause="0", cause="1", cause="2", cause="3", cause="4", and 2 more, status=503)');
  });

  it('cuts a long value that is no error', () => {
    const long = pipe('x', String.repeat(1000));

    assert.match(causeProblem(stoppedBy(Cause.die(long))), /^CallStopped: the call stopped \(cause="x{299}…, status=503\)$/u);
    assert.match(
      causeProblem({
        long,
      }),
      /^\{"long":"x{291}…$/u,
    );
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

  it.effect("tells an error of Effect without its type's marker, and a Schema's error without the issue its message tells", () => {
    return Effect.gen(function* () {
      const error = yield* Effect.flip(
        Schema.decodeUnknownEffect(NamedCount)({
          count: '1',
        }),
      );

      assert.strictEqual(causeProblem(error), 'SchemaError: Expected number\n  at ["count"]');
    });
  });

  it.each([
    {
      failure: notFound({}),
      problem: 'PlatformError: NotFound: FileSystem.open (/config)',
      what: 'a system failure',
    },
    {
      failure: notFound({
        cause: new Error('ENOENT: no such file'),
      }),
      problem: 'PlatformError: NotFound: FileSystem.open (/config) (cause=Error: ENOENT: no such file)',
      what: 'a system failure with its cause',
    },
    {
      failure: nulByte({}),
      problem: 'PlatformError: FileSystem.open: a NUL byte in the path (reason=BadArgument)',
      what: 'an argument refused',
    },
    {
      failure: nulByte({
        cause: new TypeError('an invalid argument'),
      }),
      problem: 'PlatformError: FileSystem.open: a NUL byte in the path (cause=TypeError: an invalid argument, reason=BadArgument)',
      what: 'an argument refused with its cause',
    },
  ])('tells a platform failure once, by its reason, its path or method and its cause: $what', ({ failure, problem }) => {
    assert.strictEqual(causeProblem(failure), problem);
  });

  it('leaves out a cause that is no defect: a failure, or the error a failure of our own has', () => {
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

  it('tells a value that refuses to be looked at, and an error that holds one, instead of throwing in its turn', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    assert.strictEqual(causeProblem(proxy), '[inspection threw]');
    assert.strictEqual(
      causeProblem(
        new Error('the plan broke', {
          cause: proxy,
        }),
      ),
      'Error: the plan broke',
    );
  });
});
