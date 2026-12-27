import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { readJson } from '@microeinhundert/perihelion-remote-control/testing';
import { bodyText, commandRuns, createRequests, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, Effect, Inspectable, pipe, Predicate, type Schema, String } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { TestConsole } from 'effect/testing';

import { remoteCommand } from '#src/app/cli/remote-command.ts';

/**
 * The `remote` command line, run on the given arguments.
 */
export const remote = commandRuns(remoteCommand);

/**
 * Whether a request's body asks for the version of the stage's API.
 */
const asksForVersion = (init: RequestInit | undefined) => {
  return pipe(Inspectable.toStringUnknown(bodyText(init?.body)), String.includes('"functionName":"GetApi"'));
};

/**
 * What a stage answers to every request but the question for its version.
 */
interface Answer {
  readonly body: Schema.Json;
  readonly status: number;
}

/**
 * Runs the command line against a Remote Control over HTTP that answers every request with the status and body but a
 * call of `GetApi`, which it answers with the version of the stage's API, and gives what it sent, printed (to the
 * standard output, and as errors) and ended with.
 */
const againstVersion = Effect.fnUntraced(function* (version: number, args: readonly string[], { body, status }: Answer) {
  const fetch = scriptedFetch((_input, init) => {
    if (asksForVersion(init)) {
      return Promise.resolve(
        Response.json({
          ReturnValue: {
            Version: version,
            WebSocketMessages: ['stage.subscribe', 'stage.unsubscribe'],
          },
        }),
      );
    }

    return Promise.resolve(
      Response.json(body, {
        status,
      }),
    );
  });

  const result = yield* remote(args).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch.run), Effect.result);

  return {
    errored: yield* TestConsole.errorLines,
    printed: yield* TestConsole.logLines,
    requests: createRequests(fetch)(''),
    result,
  };
});

/**
 * What a stage answers to a command that programs lights where it plays every flash of the room.
 */
export const PLAYED_AS_ASKED: Schema.Json = {
  ReturnValue: {
    FlashForecast: 'NoneHeldBack',
  },
};

/**
 * What a stage answers to a command that programs lights where its limit on flicker leaves out a flash of the room.
 */
export const FLICKER_LIMITED: Schema.Json = {
  ReturnValue: {
    FlashForecast: 'SomeHeldBack',
  },
};

/**
 * What a stage answers to a command that programs lights where it is still looking for flashes to leave out.
 */
export const STILL_LOOKING: Schema.Json = {
  ReturnValue: {
    FlashForecast: 'Looking',
  },
};

/**
 * What a person reads after a command where the limit on flicker leaves out a flash.
 */
export const LIMITED = 'in the next five seconds the stage leaves out some of the room’s flashes, to keep to its limit on flicker (get-state counts them)';

/**
 * What a person reads after a command where the stage is still looking for flashes to leave out.
 */
export const LOOKING = 'the stage is still looking whether its limit on flicker leaves out a flash of the room: watch prints what it finds, and get-state does in a moment';

/**
 * Runs the command line against a stage of another API version than the client's, which would accept every request, and
 * gives how many requests it sent, what it printed and ended with.
 */
export const againstOtherVersion = Effect.fnUntraced(function* (version: number, args: readonly string[]) {
  const { printed, requests, result } = yield* againstVersion(version, args, {
    body: {},
    status: 200,
  });

  return {
    printed,
    result,
    sent: requests.length,
  };
});

/**
 * Runs the command line against a stage of the client's API version that answers every request with the status and
 * body, and gives what it sent, the question for the version left out, printed (to the standard output, and as errors)
 * and ended with.
 */
export const againstStage = Effect.fnUntraced(function* (args: readonly string[], status: number, body: Schema.Json) {
  const { errored, printed, requests, result } = yield* againstVersion(STAGE_API_VERSION, args, {
    body,
    status,
  });

  const sent = Array.filter(
    requests,
    Predicate.not(({ init }) => {
      return asksForVersion(init);
    }),
  );

  const bodies = yield* Effect.forEach(
    sent,
    ({ init }) => {
      return readJson(Inspectable.toStringUnknown(bodyText(init?.body)));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return {
    bodies,
    errored,
    printed,
    result,
    urls: Array.map(sent, ({ url }) => {
      return url;
    }),
  };
});
