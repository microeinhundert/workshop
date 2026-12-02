import { NodeSocketServer } from '@effect/platform-node';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { freePort, SITE_HOST, siteOrigin, sitePort } from '#src/features/site/api/free-port.ts';

/**
 * A server listening on a port of the Site host, for as long as the case runs.
 */
const listeningOn = (port: number) => {
  return NodeSocketServer.make({
    host: SITE_HOST,
    port,
  });
};

describe('A free port', () => {
  it.effect('is probed on the host of the Site origin, so a port free there is the one the dev server gets', () => {
    return Effect.gen(function* () {
      const port = yield* freePort;

      assert.strictEqual(siteOrigin(port), `http://${SITE_HOST}:${port}`);
    });
  });

  it.effect('is a port of the Site host a server can listen on', () => {
    return Effect.gen(function* () {
      const port = yield* freePort;

      yield* listeningOn(port);

      assert.isAbove(port, 0);
    });
  });

  it.effect('is not one a server already listens on', () => {
    return Effect.gen(function* () {
      const taken = yield* freePort;

      yield* listeningOn(taken);

      const port = yield* freePort;

      assert.notStrictEqual(port, taken);
    });
  });

  it.effect('is the one named when the caller names one', () => {
    return Effect.gen(function* () {
      const port = yield* sitePort(Option.some(5199));

      assert.strictEqual(port, 5199);
    });
  });

  it.effect('is a free one, never the taken port, when the caller names none', () => {
    return Effect.gen(function* () {
      const taken = yield* freePort;

      yield* listeningOn(taken);

      const port = yield* sitePort(Option.none());

      assert.notStrictEqual(port, taken);
    });
  });
});
