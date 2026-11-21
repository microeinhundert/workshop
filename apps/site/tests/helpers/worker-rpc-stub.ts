import { Array, Effect, Exit, Layer, MutableRef, Option, Record, Schema, String } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { Atom } from 'effect/reactivity';

import { OperationError, type StudioFailure, StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * How the stubbed Worker answers an RPC: the encoded success, or a Studio failure.
 */
type RpcAnswer = Exit.Exit<unknown, StudioFailure>;

/**
 * The answers of the stubbed Worker by RPC tag.
 */
type RpcAnswers = Record.ReadonlyRecord<string, RpcAnswer>;

/**
 * A Studio RPC request as the page's client sends it, one per line of the request body.
 */
const RpcRequestLine = Schema.fromJsonString(
  Schema.Struct({
    id: Schema.Finite,
    tag: Schema.String,
  }),
);

/**
 * The Worker's answer to one RPC request: the exit of the call with the request's id.
 */
const RpcExit = Schema.TaggedStruct('Exit', {
  exit: Schema.Exit(Schema.Unknown, StudioFailureSchema, Schema.Unknown),
  requestId: Schema.Finite,
});

/**
 * One line of the Worker's NDJSON answer, in the JSON form of the RPC protocol.
 */
const RpcExitLine = Schema.fromJsonString(Schema.toCodecJson(RpcExit));

/**
 * The answer to an RPC the test did not expect.
 */
const unanswered = (tag: string): RpcAnswer => {
  return Exit.fail(
    OperationError.make({
      message: `The stub has no answer for ${tag}.`,
    }),
  );
};

/**
 * Answers one RPC request line from the answers by tag, recording the tag.
 */
const answerLine = Effect.fnUntraced(function* (answers: RpcAnswers, called: MutableRef.MutableRef<readonly string[]>, line: string) {
  const { id, tag } = yield* Schema.decodeEffect(RpcRequestLine)(line);
  MutableRef.update(called, Array.append(tag));

  const exit = Option.getOrElse(Record.get(answers, tag), () => {
    return unanswered(tag);
  });

  return yield* Schema.encodeEffect(RpcExitLine)(
    RpcExit.make({
      exit,
      requestId: id,
    }),
  );
});

/**
 * Answers every RPC of a request as one NDJSON response.
 */
const answerRequest = Effect.fnUntraced(function* (answers: RpcAnswers, called: MutableRef.MutableRef<readonly string[]>, request: Request) {
  const body = yield* Effect.promise(() => {
    return request.text();
  });

  const lines = yield* Effect.forEach(
    Array.filter(String.split(body, '\n'), String.isNonEmpty),
    (line) => {
      return answerLine(answers, called, line);
    },
    {
      concurrency: 1,
    },
  );

  return new Response(`${Array.join(lines, '\n')}\n`, {
    headers: {
      'content-type': 'application/ndjson',
    },
  });
});

/**
 * The answers the stubbed Worker gives the running test, by RPC tag.
 */
const ANSWERS = MutableRef.make<RpcAnswers>({});

/**
 * The tags of the RPCs the page sent since the running test began serving.
 */
const CALLED = MutableRef.make<readonly string[]>([]);

/**
 * The Worker as the page's RPC client reaches it.
 */
const worker: typeof globalThis.fetch = (input, init) => {
  return Effect.runPromise(answerRequest(MutableRef.get(ANSWERS), CALLED, new Request(input, init)));
};

/*
 * The atom runtime keeps every global layer for the life of its module, so the stub registers its `fetch` once here
 * and not once per test file: test files that share a module graph (`isolate: false`) would otherwise stack one
 * `fetch` per file and answer a page from another file's answers.
 */
Atom.runtime.addGlobalLayer(Layer.succeed(FetchHttpClient.Fetch, worker));

/**
 * Stands in for the Worker behind the Studio RPCs of a component test file. Its `fetch` reaches the page's atom
 * runtimes as a global layer, so the page's RPC client sends through it instead of the network; call it at the top
 * of the file, before any component renders. Every file gets the same stub, because the files of a Vitest worker run
 * one after another. Every test starts with `serve(answers)`, which forgets the previous test's calls and answers
 * each RPC from the given answers by tag, unknown tags with a Studio failure; `called()` lists the tags of the RPCs
 * the page sent since.
 */
export const stubStudioWorker = () => {
  return {
    called: () => {
      return MutableRef.get(CALLED);
    },
    serve: (next: RpcAnswers) => {
      MutableRef.set(ANSWERS, next);
      MutableRef.set(CALLED, []);
    },
  };
};
