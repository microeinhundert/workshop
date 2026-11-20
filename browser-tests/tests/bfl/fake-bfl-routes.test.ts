import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse, HttpRouter } from 'effect/http';

import { cannedImage } from '#src/bfl/canned-image.ts';
import { fakeBflRoutes } from '#src/bfl/fake-bfl-routes.ts';

/**
 * The fake BFL on a test server, with a client that calls it.
 */
const fakeBflLayer = HttpRouter.serve(fakeBflRoutes, { disableListenLog: true, disableLogger: true }).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * BFL's answer to an accepted submission, as the Site reads it.
 */
const SubmissionSchema = Schema.Struct({ id: Schema.String, polling_url: Schema.String });

/**
 * BFL's answer to a status poll, as the Site reads it.
 */
const StatusSchema = Schema.Struct({ id: Schema.String, result: Schema.Struct({ sample: Schema.String }), status: Schema.String });

/**
 * Submits a generation and returns the fake's decoded answer.
 */
const submit = Effect.gen(function* () {
  const response = yield* HttpClient.execute(HttpClientRequest.post('/v1/flux-3-image'));

  return yield* HttpClientResponse.schemaBodyJson(SubmissionSchema)(response);
});

layer(fakeBflLayer)('Fake BFL routes', (it) => {
  it.effect('accepts any key on the credits read', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get('/v1/credits', { headers: { 'x-key': 'any-key' } });

      const credits = yield* HttpClientResponse.schemaBodyJson(Schema.Struct({ credits: Schema.Finite }))(response);

      assert.strictEqual(response.status, 200);
      assert.isAbove(credits.credits, 0);
    });
  });

  it.effect('accepts a submission with a polling URL on the BFL API host', () => {
    return Effect.gen(function* () {
      const accepted = yield* submit;

      assert.strictEqual(accepted.polling_url, `https://api.bfl.ai/v1/get_result?id=${accepted.id}`);
    });
  });

  it.effect('gives every submission its own job', () => {
    return Effect.gen(function* () {
      const first = yield* submit;
      const second = yield* submit;

      assert.notStrictEqual(first.id, second.id);
    });
  });

  it.effect('reports a polled job as ready with its image on the BFL delivery host', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get('/v1/get_result', { urlParams: { id: 'job-7' } });

      const status = yield* HttpClientResponse.schemaBodyJson(StatusSchema)(response);

      assert.deepStrictEqual(status, { id: 'job-7', result: { sample: 'https://delivery.bfl.ai/results/job-7.png' }, status: 'Ready' });
    });
  });

  it.effect('rejects a status poll that names no job', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get('/v1/get_result');

      assert.strictEqual(response.status, 400);
    });
  });

  it.effect('delivers the canned image as a PNG', () => {
    return Effect.gen(function* () {
      const image = yield* cannedImage;

      const response = yield* HttpClient.get('/results/job-7.png');
      const body = yield* response.arrayBuffer;

      assert.strictEqual(response.headers['content-type'], 'image/png');
      assert.deepStrictEqual(new Uint8Array(body), image);
    });
  });
});
