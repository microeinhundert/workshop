import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Schema } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse, HttpRouter } from 'effect/http';

import { BflScript } from '#src/features/bfl/lib/bfl-script.ts';
import { fakeBflRoutes } from '#src/features/bfl/lib/fake-bfl-routes.ts';
import { type BflBehaviour, INVALID_BFL_KEY } from '#src/features/bfl/model/bfl-behaviour.ts';
import { cannedImage } from '#src/features/stand-in/lib/canned-image.ts';

/**
 * The fake BFL on a test server, with its script and a client that calls it.
 */
const fakeBflLayer = HttpRouter.serve(fakeBflRoutes, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(BflScript.layer), Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * A key the fake accepts.
 */
const KEY = {
  'x-key': 'any-key',
};

/**
 * BFL's answer to an accepted submission, as the Site reads it.
 */
const SubmissionSchema = Schema.Struct({
  id: Schema.String,
  polling_url: Schema.String,
});

/**
 * BFL's answer to a status poll, as the Site reads it.
 */
const StatusSchema = Schema.Struct({
  details: Schema.optionalKey(
    Schema.Struct({
      error: Schema.optionalKey(Schema.String),
      'Moderation Reasons': Schema.String.pipe(Schema.Array, Schema.optionalKey),
    }),
  ),
  id: Schema.String,
  result: Schema.optionalKey(
    Schema.Struct({
      sample: Schema.String,
    }),
  ),
  status: Schema.String,
});

/**
 * Sends a submission with an accepted key.
 */
const submission = HttpClient.execute(
  HttpClientRequest.post('/v1/flux-3.1-image', {
    headers: KEY,
  }),
);

/**
 * Submits a generation and returns the fake's decoded answer.
 */
const submit = Effect.flatMap(submission, HttpClientResponse.schemaBodyJson(SubmissionSchema));

/**
 * Polls a job and returns the fake's decoded answer.
 */
const poll = (id: string) => {
  return Effect.flatMap(
    HttpClient.get('/v1/get_result', {
      headers: KEY,
      urlParams: {
        id,
      },
    }),
    HttpClientResponse.schemaBodyJson(StatusSchema),
  );
};

/**
 * The bytes the fake delivers at a result path.
 */
const delivered = Effect.fnUntraced(function* (path: string) {
  const response = yield* HttpClient.get(path);

  const body = yield* response.arrayBuffer;

  return new Uint8Array(body);
});

/**
 * Submits a generation under a behaviour and polls it.
 */
const submitAndPoll = Effect.fnUntraced(function* (behaviour: BflBehaviour) {
  const bflScript = yield* BflScript;
  yield* bflScript.select(behaviour);
  const accepted = yield* submit;

  return yield* poll(accepted.id);
});

layer(fakeBflLayer)('Fake BFL routes', (it) => {
  it.effect('accepts any key but the designated invalid one on the credits read', () => {
    return Effect.gen(function* () {
      const accepted = yield* HttpClient.get('/v1/credits', {
        headers: KEY,
      });

      const rejected = yield* HttpClient.get('/v1/credits', {
        headers: {
          'x-key': INVALID_BFL_KEY,
        },
      });

      assert.deepStrictEqual([accepted.status, rejected.status], [200, 403]);
    });
  });

  it.effect('refuses a request without a key', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get('/v1/credits');

      assert.strictEqual(response.status, 403);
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

  it.effect.each<{
    readonly behaviour: BflBehaviour;
  }>([
    {
      behaviour: 'success',
    },
    {
      behaviour: 'invalid-key',
    },
  ])('finishes a $behaviour job at once with its image on the BFL delivery host', ({ behaviour }) => {
    return Effect.gen(function* () {
      const status = yield* submitAndPoll(behaviour);

      assert.deepStrictEqual(status, {
        id: status.id,
        result: {
          sample: `https://delivery.bfl.ai/results/${status.id}.png`,
        },
        status: 'Ready',
      });
    });
  });

  it.effect('keeps a pending job pending', () => {
    return Effect.gen(function* () {
      const status = yield* submitAndPoll('pending');

      assert.deepStrictEqual(status, {
        id: status.id,
        status: 'Pending',
      });
    });
  });

  it.effect('ends a failed job in an error with its reason', () => {
    return Effect.gen(function* () {
      const status = yield* submitAndPoll('failed');

      assert.deepStrictEqual(status, {
        details: {
          error: 'The fake BFL failed this generation.',
        },
        id: status.id,
        status: 'Error',
      });
    });
  });

  it.effect('reports a moderated job as content moderated, with the categories its moderation flagged', () => {
    return Effect.gen(function* () {
      const status = yield* submitAndPoll('moderated');

      assert.deepStrictEqual(status, {
        details: {
          'Moderation Reasons': ['Violence'],
        },
        id: status.id,
        status: 'Content Moderated',
      });
    });
  });

  it.effect('refuses a submission for lack of credits', () => {
    return Effect.gen(function* () {
      const bflScript = yield* BflScript;
      yield* bflScript.select('insufficient-credits');

      const response = yield* submission;

      assert.strictEqual(response.status, 402);
    });
  });

  it.effect('keeps the behaviour a job was submitted under when another is selected', () => {
    return Effect.gen(function* () {
      const bflScript = yield* BflScript;
      const pending = yield* submitAndPoll('pending');

      yield* bflScript.select('success');
      const status = yield* poll(pending.id);

      assert.strictEqual(status.status, 'Pending');
    });
  });

  it.effect('reports a job it never accepted as not found', () => {
    return Effect.gen(function* () {
      const status = yield* poll('unknown-job');

      assert.deepStrictEqual(status, {
        id: 'unknown-job',
        status: 'Task not found',
      });
    });
  });

  it.effect('rejects a status poll that names no job', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get('/v1/get_result', {
        headers: KEY,
      });

      assert.strictEqual(response.status, 400);
    });
  });

  it.effect('delivers the same canned PNG for every job', () => {
    return Effect.gen(function* () {
      const image = yield* cannedImage;

      const first = yield* delivered('/results/fake-job-1.png');
      const second = yield* delivered('/results/fake-job-2.png');

      assert.deepStrictEqual(first, image);
      assert.deepStrictEqual(second, image);
    });
  });
});
