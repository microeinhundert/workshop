import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Context, Duration, Effect, Layer, pipe, Schema, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { AnswerDecoder } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * The program that writes to GitHub.
 */
const GH = 'gh';

/**
 * How long `gh` may take for one call.
 */
const CALL_DEADLINE = Duration.seconds(60);

/**
 * Decodes the text of a JSON answer.
 */
const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Encodes a JSON body as the text `gh` reads from standard input.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The first line of what `gh` wrote to standard error, which names the refusal.
 */
const firstLine = (text: string) => {
  return pipe(String.trim(text), String.split('\n'), Array.headNonEmpty);
};

/**
 * The methods of the REST API that change something.
 */
export type WriteMethod = 'DELETE' | 'PATCH' | 'POST' | 'PUT';

/**
 * One write: the method, the REST path and the JSON body, which `gh` reads from standard input.
 */
export interface WriteRequest {
  readonly body: Schema.Json;
  readonly method: WriteMethod;
  readonly path: string;
}

/**
 * A function that sends one write to GitHub's REST API and answers its JSON, `null` for an answer with no body (204).
 */
type Send = (request: WriteRequest) => Effect.Effect<Schema.Json, GitHubFailed>;

/**
 * Runs `gh api --method <method> <path> --input -` with the body on standard input, within the deadline of a call: what
 * `gh` printed, failing with `GitHubFailed` where it cannot run, does not end in time or exits non-zero.
 */
const runGh = Effect.fn('GitHubWriter.runGh')(function* (childProcessSpawner: ChildProcessSpawner.ChildProcessSpawner['Service'], request: WriteRequest) {
  const what = `gh api --method ${request.method} ${request.path}`;

  const text = yield* Effect.mapError(encodeJson(request.body), (failure) => {
    return GitHubFailed.make({
      message: `${what} has a body that is not JSON: ${failure.message}`,
    });
  });

  const run = yield* runBoundedProcess(
    ChildProcess.make(GH, ['api', '--method', request.method, request.path, '--input', '-'], {
      forceKillAfter: WRITE_GRACE,
      stdin: Stream.encodeText(Stream.make(text)),
    }),
    CALL_DEADLINE,
  ).pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner),
    Effect.mapError((failure) => {
      return GitHubFailed.make({
        message: `${what} did not finish: ${failure.message}`,
      });
    }),
  );

  if (run.exitCode !== 0) {
    return yield* GitHubFailed.make({
      message: `${what} exited with ${run.exitCode}: ${firstLine(run.stderr)}`,
    });
  }

  return run.stdout;
});

/**
 * Sends a write through `gh`, which takes its token from `GH_TOKEN` or `GITHUB_TOKEN` of the environment: the answer as
 * parsed JSON (`null` where `gh` prints nothing, as GitHub does with 204), failing with `GitHubFailed` where `gh` fails
 * or prints something else.
 */
const ghSend = (childProcessSpawner: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return Effect.fn('GitHubWriter.send')(function* (request: WriteRequest) {
    const printed = yield* runGh(childProcessSpawner, request);

    if (String.isEmpty(String.trim(printed))) {
      return null;
    }

    return yield* Effect.mapError(decodeJson(printed), (failure) => {
      return GitHubFailed.make({
        message: `gh api --method ${request.method} ${request.path} did not print JSON: ${failure.message}`,
      });
    });
  });
};

/**
 * The writes from one function that sends a request: the answer of a write, decoded by the decoder the caller passes.
 */
const fromSend = (send: Send) => {
  return {
    write: Effect.fn('GitHubWriter.write')(function* <Answer>(request: WriteRequest, decode: AnswerDecoder<Answer>) {
      const answer = yield* send(request);

      return yield* decode(answer).pipe(
        Effect.mapError((failure) => {
          return GitHubFailed.make({
            message: `GitHub's answer to ${request.method} ${request.path} is not what the commands expect: ${failure.message}`,
          });
        }),
      );
    }),
  };
};

/**
 * GitHub's REST API as the agent's commands write it, through `gh api`: the one seam every write of a command goes
 * through.
 */
export class GitHubWriter extends Context.Service<GitHubWriter>()('@microeinhundert/agent-kit/shared/api/github-writer/GitHubWriter', {
  make: Effect.gen(function* () {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    return fromSend(ghSend(childProcessSpawner));
  }),
}) {
  /**
   * The live service over the process spawner, which `NodeServices.layer` provides.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);

  /**
   * A service whose writes are the given function, the seam the tests script.
   */
  static readonly layerFrom = (send: Send) => {
    return Layer.succeed(this, this.of(fromSend(send)));
  };
}
