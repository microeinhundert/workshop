import { runProcess } from '@studio/effect-kit';
import { Array, Duration, Effect, Function, Match, Option, pipe, Schema, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { type GhFailureKind, ghFailureKind } from '#src/features/github/model/gh-failure-kind.ts';
import { ExternalNotFound, ExternalProtocolViolated, ExternalRefused, ExternalSetupFailed, ExternalTimedOut } from '#src/shared/model/protocol-failures.ts';

/**
 * The program every GitHub adapter runs: GitHub's CLI, signed in as the user (`gh auth login`) or through `GH_TOKEN`.
 */
const GH = 'gh';

/**
 * How long a stopped `gh` may take to end before it is killed.
 */
const GH_SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Where a GitHub adapter works: the repository (`owner/name`) and how long one `gh` call may take before it is stopped.
 */
export interface GitHubConnection {
  readonly repository: string;
  readonly timeout: Duration.Duration;
}

/**
 * One `gh` call: its arguments, and the JSON body it reads on standard input (`--input -`), if any, so no field value
 * goes on its command line unescaped.
 */
export interface GhRequest {
  readonly args: readonly string[];
  readonly input: Option.Option<string>;
}

/**
 * The fields of a failure of a `gh` call made for the given operation, with the given problem.
 */
const failureFields = (operation: string, problem: string) => {
  return {
    executable: GH,
    message: `${GH} ${operation}: ${problem}`,
    operation,
  };
};

/**
 * The failure of a `gh` call of the given kind, with what `gh` wrote on standard error.
 */
const failureOf = (operation: string, kind: GhFailureKind, stderr: string) => {
  return Match.value(kind).pipe(
    Match.when('not_found', () => {
      return ExternalNotFound.make(failureFields(operation, `not found: ${stderr}`));
    }),
    Match.when('setup', () => {
      return ExternalSetupFailed.make(failureFields(operation, `setup failed: ${stderr}`));
    }),
    Match.orElse((refusal) => {
      return ExternalRefused.make({
        ...failureFields(operation, `refused (${refusal}): ${stderr}`),
        kind: refusal,
      });
    }),
  );
};

/**
 * The failure of a `gh` call whose answer the adapter cannot read.
 */
export const unreadableAnswer = (operation: string, problem: string) => {
  return ExternalProtocolViolated.make(failureFields(operation, `protocol violated: ${problem}`));
};

/**
 * The `gh` command of a request, with its body on standard input or none.
 */
const ghCommand = (request: GhRequest) => {
  return ChildProcess.make(GH, request.args, {
    forceKillAfter: GH_SHUTDOWN_GRACE,
    stdin: Option.match(request.input, {
      onNone: Function.constant<ChildProcess.CommandInput>('ignore'),
      onSome: (text) => {
        return Stream.encodeText(Stream.make(text));
      },
    }),
  });
};

/**
 * Runs `gh` with a request made for the given operation and returns what it printed. A `gh` that cannot be started fails
 * with `ExternalSetupFailed`, one a signal ends with `ExternalProtocolViolated`, one still running after the
 * connection's timeout with `ExternalTimedOut`, and a failing one with the protocol failure of its kind
 * (`ghFailureKind`): `ExternalNotFound`, `ExternalRefused` or `ExternalSetupFailed`.
 */
export const runGh = Effect.fn('runGh')(
  function* (_connection: GitHubConnection, operation: string, request: GhRequest) {
    const run = yield* runProcess(ghCommand(request)).pipe(
      Effect.catchTags({
        PlatformError: (error) => {
          return Effect.fail(
            ExternalSetupFailed.make({
              ...failureFields(operation, `it could not be run: ${error.message}`),
              cause: error,
            }),
          );
        },
        ProcessSignalled: (error) => {
          return Effect.fail(unreadableAnswer(operation, `it was ended by ${error.signal}`));
        },
      }),
    );

    if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
      const stderr = String.trim(run.stderr);

      return yield* failureOf(operation, ghFailureKind(run.exitCode, stderr), stderr);
    }

    return run.stdout;
  },
  (effect, connection, operation) => {
    return Effect.timeoutOrElse(effect, {
      duration: connection.timeout,
      orElse: () => {
        return Effect.fail(ExternalTimedOut.make(failureFields(operation, `no answer within ${Duration.format(connection.timeout)}`)));
      },
    });
  },
);

/**
 * A reader of `gh` answers of the given schema, as JSON: runs a request and decodes what `gh` printed, an answer it
 * cannot decode failing with `ExternalProtocolViolated`. Build it at module scope.
 */
export const ghReader = <Answer, Encoded>(schema: Schema.Codec<Answer, Encoded>) => {
  const decode = Schema.decodeEffect(Schema.fromJsonString(schema));

  return Effect.fn('readGh')(function* (connection: GitHubConnection, operation: string, request: GhRequest) {
    const text = yield* runGh(connection, operation, request);

    return yield* Effect.mapError(decode(text), (error) => {
      return unreadableAnswer(operation, `gh printed an answer the adapter cannot read: ${error.message}`);
    });
  });
};

/**
 * The GraphQL variables `owner` and `name` of the connection's repository, as `gh api graphql` fields.
 */
export const repositoryFields = (connection: GitHubConnection) => {
  const parts = pipe(connection.repository, String.split('/'));

  return ['-f', `owner=${Option.getOrElse(Array.get(parts, 0), Function.constant(''))}`, '-f', `name=${Option.getOrElse(Array.get(parts, 1), Function.constant(''))}`];
};

/**
 * A `gh api` request without a body.
 */
export const ghApi = (...args: readonly string[]): GhRequest => {
  return {
    args: ['api', ...args],
    input: Option.none(),
  };
};

/**
 * The refusal of an input the adapter cannot send to GitHub, such as a key that is not an issue number.
 */
export const invalidInput = (operation: string, problem: string) => {
  return ExternalRefused.make({
    ...failureFields(operation, `refused (invalid): ${problem}`),
    kind: 'invalid',
  });
};

/**
 * Writes a JSON body as text.
 */
const encodeBody = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * A `gh api` request that sends the given JSON body on standard input (`--input -`).
 */
export const ghApiWithBody = Effect.fn('ghApiWithBody')(function* (body: Schema.Json, ...args: readonly string[]) {
  const input = yield* Effect.orDie(encodeBody(body));

  return {
    args: ['api', ...args, '--input', '-'],
    input: Option.some(input),
  } satisfies GhRequest;
});
