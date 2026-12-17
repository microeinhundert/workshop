import type { ProcessUnfinished } from '@microeinhundert/effect-kit';
import { type GhCall, ghRun } from '@microeinhundert/git';
import { Array, Duration, Effect, Function, Match, Option, pipe, Schema, String, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { type GhFailureKind, ghFailureKind } from '#src/features/github/model/gh-failure-kind.ts';
import { processSetupFailed } from '#src/shared/api/process-setup-failed.ts';
import { callFailureFields, type ExternalFailure, ExternalNotFound, ExternalProtocolViolated, ExternalRefused, ExternalSetupFailed, ExternalTimedOut, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';

/**
 * The program every GitHub adapter runs: GitHub's CLI, signed in as the user (`gh auth login`) or through `GH_TOKEN`.
 */
const GH = 'gh';

/**
 * GitHub's own host, where a connection without a host of its own works.
 */
export const GITHUB_HOST = 'github.com';

/**
 * Where a GitHub adapter works: the host (a GitHub Enterprise Server's, or none for `gh`'s default, `github.com` unless
 * `GH_HOST` says otherwise), the repository (`owner/name`) and how long one `gh` call may take before it is stopped.
 */
export interface GitHubConnection {
  readonly host: Option.Option<string>;
  readonly repository: string;
  readonly timeout: Duration.Duration;
}

/**
 * One `gh` call: its arguments, the folder it runs in (none: the process's own), and the JSON body it reads on standard
 * input (`--input -`), if any, so no field value goes on its command line unescaped.
 */
export interface GhRequest {
  readonly args: readonly string[];
  readonly cwd: Option.Option<string>;
  readonly input: Option.Option<string>;
}

/**
 * The failure of a `gh` call of the given kind, with what `gh` wrote on standard error.
 */
const failureOf = (operation: string, kind: GhFailureKind, stderr: string) => {
  return Match.value(kind).pipe(
    Match.when('not_found', () => {
      return ExternalNotFound.make(callFailureFields(GH, operation, `not found: ${stderr}`));
    }),
    Match.when('setup', () => {
      return ExternalSetupFailed.make(callFailureFields(GH, operation, `setup failed: ${stderr}`));
    }),
    Match.whenOr('auth', 'invalid', 'network', (refusal) => {
      return ExternalRefused.make({
        ...callFailureFields(GH, operation, `refused (${refusal}): ${stderr}`),
        kind: refusal,
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The failure of a `gh` call whose answer the adapter cannot read.
 */
const unreadableAnswer = (operation: string, problem: string) => {
  return ExternalProtocolViolated.make(callFailureFields(GH, operation, `protocol violated: ${problem}`));
};

/**
 * Where a `gh` call is sent and how long it may take: the connection without its repository.
 */
export type GhEndpoint = Omit<GitHubConnection, 'repository'>;

/**
 * The `gh` arguments that send a request to the connection's host: `--hostname` with a host of its own, none without.
 */
const hostArgs = (connection: GhEndpoint) => {
  return Option.match(connection.host, {
    onNone: Array.empty<string>,
    onSome: (host) => {
      return ['--hostname', host];
    },
  });
};

/**
 * The protocol failure of a `gh` that did not run to its end: one that cannot be started or was lost is a failed setup,
 * one a signal ends an unreadable answer, one still running after the connection's timeout a timeout.
 */
const ghUnfinished = (connection: GhEndpoint, operation: string) => {
  return (error: Pick<ProcessUnfinished, 'reason'>) => {
    return Match.value(error.reason).pipe(
      Match.tags({
        ProcessLost: processSetupFailed(GH, operation),
        ProcessNotStarted: processSetupFailed(GH, operation),
      }),
      Match.tag('ProcessSignalled', (reason) => {
        return unreadableAnswer(operation, `it was ended by ${reason.signal}`);
      }),
      Match.tag('ProcessTimedOut', () => {
        return ExternalTimedOut.make(callFailureFields(GH, operation, `no answer within ${Duration.format(connection.timeout)}`));
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The call `gh` makes for a request on the connection's host: the request's arguments with the host's, and the folder
 * and standard input only where the request names them.
 */
const ghCallOf = (connection: GhEndpoint, request: GhRequest): GhCall => {
  return {
    args: [...request.args, ...hostArgs(connection)],
    ...Option.match(request.cwd, {
      onNone: Function.constant({}),
      onSome: (cwd) => {
        return {
          cwd,
        };
      },
    }),
    ...Option.match(request.input, {
      onNone: Function.constant({}),
      onSome: (input) => {
        return {
          input,
        };
      },
    }),
  };
};

/**
 * Runs `gh` with a request made for the given operation, on the connection's host, and returns what it printed. A `gh`
 * that cannot be started fails with `ExternalSetupFailed`, one a signal ends with `ExternalProtocolViolated`, one still
 * running after the connection's timeout with `ExternalTimedOut`, and a failing one with the protocol failure of its
 * kind (`ghFailureKind`): `ExternalNotFound`, `ExternalRefused` or `ExternalSetupFailed`.
 */
export const runGh = Effect.fn('runGh')(function* (connection: GhEndpoint, operation: string, request: GhRequest) {
  const run = yield* ghRun(ghCallOf(connection, request), {
    deadline: connection.timeout,
  }).pipe(Effect.mapError(ghUnfinished(connection, operation)));

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    const stderr = String.trim(run.stderr);

    return yield* failureOf(operation, ghFailureKind(run.exitCode, stderr), stderr);
  }

  return run.stdout;
});

/**
 * A reader of `gh` answers of the given schema, as JSON: runs a request and decodes what `gh` printed, an answer it
 * cannot decode failing with `ExternalProtocolViolated`. Build it at module scope.
 */
export const ghReader = <Answer, Encoded>(schema: Schema.Codec<Answer, Encoded>) => {
  const decode = Schema.decodeEffect(Schema.fromJsonString(schema));

  return Effect.fn('readGh')(function* (connection: GhEndpoint, operation: string, request: GhRequest) {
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
    cwd: Option.none(),
    input: Option.none(),
  };
};

/**
 * The refusal of an input the adapter cannot send to GitHub, such as a key that is not an issue number.
 */
export const invalidInput = (operation: string, problem: string) => {
  return ExternalRefused.make({
    ...callFailureFields(GH, operation, `refused (invalid): ${problem}`),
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

  const request: GhRequest = {
    args: ['api', ...args, '--input', '-'],
    cwd: Option.none(),
    input: Option.some(input),
  };

  return request;
});

/**
 * The same failure with the given note after its message, such as what a call had already done before it failed.
 */
export const withNote = (failure: ExternalFailure, note: string): ExternalFailure => {
  const changes = {
    message: `${failure.message}; ${note}`,
  };

  return Match.valueTags(failure, {
    ExternalNotFound: (found) => {
      return ExternalNotFound.make(Struct.assign(Struct.omit(found, ['_tag']), changes));
    },
    ExternalProtocolViolated: (violated) => {
      return ExternalProtocolViolated.make(Struct.assign(Struct.omit(violated, ['_tag']), changes));
    },
    ExternalRefused: (refused) => {
      return ExternalRefused.make(Struct.assign(Struct.omit(refused, ['_tag']), changes));
    },
    ExternalSetupFailed: (setup) => {
      return ExternalSetupFailed.make(Struct.assign(Struct.omit(setup, ['_tag']), changes));
    },
    ExternalTimedOut: (timedOut) => {
      return ExternalTimedOut.make(Struct.assign(Struct.omit(timedOut, ['_tag']), changes));
    },
    ExternalUnsupported: (unsupported) => {
      return ExternalUnsupported.make(Struct.assign(Struct.omit(unsupported, ['_tag']), changes));
    },
  });
};
