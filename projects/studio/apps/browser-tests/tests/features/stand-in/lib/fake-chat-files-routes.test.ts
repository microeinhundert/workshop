import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { HttpClient, HttpRouter } from 'effect/http';

import { cannedImage } from '#src/features/stand-in/lib/canned-image.ts';
import { CHAT_FILES_PREFIX, fakeChatFilesRoutes } from '#src/features/stand-in/lib/fake-chat-files-routes.ts';

/**
 * The fake chat files on a test server, with a client that calls it.
 */
const fakeChatFilesLayer = HttpRouter.serve(fakeChatFilesRoutes, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

layer(fakeChatFilesLayer)('Fake chat files routes', (it) => {
  it.effect('serves the canned image for any attachment', () => {
    return Effect.gen(function* () {
      const image = yield* cannedImage;

      const response = yield* HttpClient.get(`${CHAT_FILES_PREFIX}/person.png`, {
        urlParams: {
          signature: 'test',
        },
      });

      const body = yield* response.arrayBuffer;

      assert.strictEqual(response.headers['content-type'], 'image/png');
      assert.deepStrictEqual(new Uint8Array(body), image);
    });
  });

  it.effect('answers nothing outside the attachment prefix', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get('/person.png');

      assert.strictEqual(response.status, 404);
    });
  });
});
