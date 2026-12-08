import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Predicate, Schema } from 'effect';

import { callExternal } from '#src/shared/api/external-call.ts';
import { ExternalNotFound, ExternalRefused, ExternalSetupFailed, ExternalTimedOut } from '#src/shared/model/protocol-failures.ts';
import { defineOperation, type ExternalExecutable } from '#src/shared/model/protocol-message.ts';
import { fixtureExecutable, fixtureJsonRecord, fixtureRecord, RECORD_CALL } from '#tests/helpers/fixture-executables.ts';

/**
 * A stand-in operation that sends a token and receives a count.
 */
const COUNT_WITH_TOKEN = defineOperation(
  'count_with_token',
  Schema.Struct({
    token: Schema.String,
  }),
  Schema.Struct({
    count: Schema.Finite,
  }),
);

/**
 * The secret the stand-in operation carries.
 */
const TOKEN = 'secret-token-123';

/**
 * The kinds of refusal that fail with `ExternalRefused`.
 */
const REFUSALS: readonly {
  readonly kind: 'auth' | 'invalid' | 'network';
}[] = [
  {
    kind: 'auth',
  },
  {
    kind: 'invalid',
  },
  {
    kind: 'network',
  },
];

/**
 * The fields of a failure of the stand-in operation on the given adapter, with the given problem.
 */
const callFailure = (adapter: string, problem: string) => {
  return {
    adapter,
    message: `${adapter} count_with_token: ${problem}`,
    operation: 'count_with_token',
  };
};

/**
 * A script that prints the file `response.json` of its folder and exits with the given code.
 */
const respond = (exitCode: number) => {
  return `cat > /dev/null; cat "$(dirname "$0")/response.json"; exit ${exitCode}`;
};

/**
 * Calls the given executable with the stand-in operation and its token.
 */
const callCount = (external: ExternalExecutable) => {
  return callExternal(external, COUNT_WITH_TOKEN, {
    token: TOKEN,
  });
};

/**
 * The failure of the stand-in operation on a fixture of the given script and files, called with the given timeout.
 */
const failureOf = Effect.fnUntraced(function* (script: string, files: FileTree = {}, timeout: Duration.Duration = Duration.seconds(5)) {
  const external = yield* fixtureExecutable(script, files, timeout);

  return yield* Effect.flip(callCount(external));
});

// A live clock, since the timeout case runs a real process whose deadline never comes on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('External call', (it) => {
  it.effect('returns the output of an executable that exits with 0', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(respond(0), {
        'response.json': {
          output: {
            count: 3,
          },
          protocol: 1,
        },
      });

      const output = yield* callCount(external);

      assert.deepStrictEqual(output, {
        count: 3,
      });
    });
  });

  it.effect('runs the executable on the operation alone and sends the input, secrets included, on standard input', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(`${RECORD_CALL}; cat "$(dirname "$0")/response.json"`, {
        'response.json': {
          output: {
            count: 0,
          },
          protocol: 1,
        },
      });

      yield* callCount(external);

      const argv = yield* fixtureRecord(external, 'argv');
      const stdin = yield* fixtureJsonRecord(external, 'stdin');

      assert.deepStrictEqual(
        [argv, stdin],
        [
          'count_with_token\n',
          {
            input: {
              token: TOKEN,
            },
            protocol: 1,
          },
        ],
      );
    });
  });

  it.effect('fails with ExternalNotFound when the remote refuses with not_found', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(respond(1), {
        'response.json': {
          error: {
            kind: 'not_found',
            message: 'No issue T-1.',
          },
          protocol: 1,
        },
      });

      deepStrictEqual(failure, ExternalNotFound.make(callFailure(failure.adapter, 'not found: No issue T-1.')));
    });
  });

  it.effect.each(REFUSALS)('fails with ExternalRefused when the remote refuses with $kind', ({ kind }) => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(respond(1), {
        'response.json': {
          error: {
            kind,
            message: 'No.',
          },
          protocol: 1,
        },
      });

      deepStrictEqual(
        failure,
        ExternalRefused.make({
          ...callFailure(failure.adapter, `refused (${kind}): No.`),
          kind,
        }),
      );
    });
  });

  it.effect('fails with ExternalUnsupported when the adapter does not support the operation', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(respond(1), {
        'response.json': {
          error: {
            kind: 'unsupported',
            message: 'No count here.',
          },
          protocol: 1,
        },
      });

      assert.strictEqual(failure._tag, 'ExternalUnsupported');
    });
  });

  it.effect('fails with ExternalSetupFailed, with what it wrote on standard error, when the executable exits with 2', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(`cat > /dev/null; echo 'jq is not installed' >&2; exit 2`);

      deepStrictEqual(failure, ExternalSetupFailed.make(callFailure(failure.adapter, 'setup failed: jq is not installed')));
    });
  });

  it.effect('fails with ExternalSetupFailed with the platform error as its cause when the executable cannot be run', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        callCount({
          executable: '/nonexistent/harness-kit-adapter',
          timeout: Duration.seconds(5),
        }),
      );

      assert.isTrue(Predicate.isTagged(failure, 'ExternalSetupFailed') && Predicate.isTagged(failure.cause, 'PlatformError'));
    });
  });

  it.effect.each([
    {
      case: 'output that is not JSON',
      files: {},
      script: `cat > /dev/null; echo 'count: 3'`,
    },
    {
      case: 'another protocol version',
      files: {
        'response.json': {
          output: {
            count: 3,
          },
          protocol: 2,
        },
      },
      script: respond(0),
    },
    {
      case: 'no protocol version',
      files: {
        'response.json': {
          output: {
            count: 3,
          },
        },
      },
      script: respond(0),
    },
    {
      case: 'output of another form',
      files: {
        'response.json': {
          output: {
            total: 3,
          },
          protocol: 1,
        },
      },
      script: respond(0),
    },
    {
      case: 'a refusal without an error',
      files: {},
      script: `cat > /dev/null; echo 'it broke'; exit 1`,
    },
    {
      case: 'an exit code outside the protocol',
      files: {},
      script: `cat > /dev/null; exit 3`,
    },
    {
      case: 'a signal',
      files: {},
      script: `kill -9 $$`,
    },
  ])('fails with ExternalProtocolViolated on $case', ({ files, script }) => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(script, files);

      assert.strictEqual(failure._tag, 'ExternalProtocolViolated');
    });
  });

  it.effect('fails with ExternalTimedOut when the executable runs longer than its timeout', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(`exec sleep 10`, {}, Duration.millis(300));

      deepStrictEqual(failure, ExternalTimedOut.make(callFailure(failure.adapter, 'no answer within 300ms')));
    });
  });
});
