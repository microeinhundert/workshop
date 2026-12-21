import { readJson } from '@microeinhundert/perihelion-remote-control/testing';
import { bodyText, createRequests, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, Effect, type Schema } from 'effect';
import { Command } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';
import { TestConsole } from 'effect/testing';

import { remoteCommand } from '#src/app/cli/remote-command.ts';

/**
 * The `remote` command line, run on the given arguments.
 */
export const remote = Command.runWith(remoteCommand, {
  version: '0.0.0',
});

/**
 * Runs the command line against a Remote Control over HTTP that answers every request with the status and body, and
 * gives what it sent, printed (to the standard output, and as errors) and ended with.
 */
export const againstStage = Effect.fnUntraced(function* (args: readonly string[], status: number, body: Schema.Json) {
  const fetch = scriptedFetch(() => {
    return Promise.resolve(
      Response.json(body, {
        status,
      }),
    );
  });

  const result = yield* remote(args).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch.run), Effect.result);
  const requests = createRequests(fetch)('');

  const bodies = yield* Effect.forEach(
    requests,
    (request) => {
      return readJson(globalThis.String(bodyText(request.init?.body)));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return {
    bodies,
    errored: yield* TestConsole.errorLines,
    printed: yield* TestConsole.logLines,
    result,
    urls: Array.map(requests, (request) => {
      return request.url;
    }),
  };
});
