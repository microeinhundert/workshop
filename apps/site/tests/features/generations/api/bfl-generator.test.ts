import { assert, describe, it } from '@effect/vitest';
import { bodyText, type FetchStub, firstRequest, respondWith, scriptedFetch } from '@studio/test-kit/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/http-client-stub.ts';
import { answerNext, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Option, Record, Redacted, Result, Schema } from 'effect';

import { referenceImagesOf } from '#src/features/drafts/model/reference-images.ts';
import { requireReplacementLayout } from '#src/features/drafts/model/replacement-layout.ts';
import { type Resolution, RESOLUTIONS } from '#src/features/drafts/model/resolution.ts';
import { BflImageGenerator } from '#src/features/generations/api/bfl-generator.ts';
import { BflSubmissionBodySchema } from '#src/features/generations/api/bfl-requests.ts';
import { acceptedSubmission, BFL_POLL_URL, BFL_SUBMIT_URL, imageResponse, untrustedRedirect } from '#tests/helpers/bfl-api.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';

/**
 * Scene bytes of the submitted composition.
 */
const SCENE = new Uint8Array([1, 2, 3]);

/**
 * Identity bytes of the submitted composition.
 */
const PERSON = new Uint8Array([4, 5, 6]);

/**
 * BFL key the generator authenticates with, redacted as the credential vault returns it.
 */
const TEST_KEY = Redacted.make('test-key');

/**
 * Provider answer to a request BFL could not serve right now.
 */
const unavailable = () => {
  return new Response(null, {
    status: 503,
  });
};

/**
 * Fetch stub that answers the first request as unavailable and the next one with the given response.
 */
const unavailableOnce = (response: Response) => {
  const fetch = scriptedFetch(() => {
    return Promise.resolve(response);
  });

  answerNext(fetch, () => {
    return Promise.resolve(unavailable());
  });

  return fetch;
};

/**
 * Delivery URL the download tests fetch.
 */
const RESULT_URL = 'https://delivery.bfl.ai/result.png';

/**
 * Decodes the JSON body of a BFL submission through the adapter's wire schema.
 */
const decodeSubmission = Schema.decodeUnknownEffect(Schema.fromJsonString(BflSubmissionBodySchema));

/**
 * Stored PNG reference image whose bytes the provider reads.
 */
const storedReference = (id: string, bytes: Uint8Array) => {
  return {
    asset: {
      body: bytes,
      mime: 'image/png',
      readBytes: Effect.succeed(bytes),
      size: bytes.length,
    },
    id,
  };
};

/**
 * One-byte image as the delivery host serves it.
 */
const tinyImage = () => {
  return imageResponse(new Uint8Array([1]));
};

/**
 * The adapter under test, sending every request through the given fetch stub.
 */
const generatorWith = Effect.fnUntraced(function* (fetch: FetchStub) {
  const client = yield* stubClient(fetch.run);

  return new BflImageGenerator(client);
});

/**
 * Submits the default composition at a resolution class and captures the request the provider sent.
 */
const submissionAt = Effect.fn('submissionAt')(function* (resolution: Resolution) {
  const fetch = respondWith(acceptedSubmission);
  const generator = yield* generatorWith(fetch);
  yield* generator.submit(
    {
      // The provider encodes images in insertion order, so the scene must be inserted first.
      images: Record.fromEntries([
        ['scene', storedReference('scene', SCENE)],
        ['person', storedReference('person', PERSON)],
      ]),
      prompt: Result.getOrThrow(
        requireReplacementLayout({
          boxes: layout(),
          prompt: CAPTION,
          referenceImages: referenceImagesOf({
            references: [],
          }),
        }),
      ).toPrompt(),
      resolution,
    },
    TEST_KEY,
  );
  const { init, url } = firstRequest(fetch);
  const payload = yield* decodeSubmission(bodyText(init?.body));

  return {
    init,
    payload,
    url,
  };
});

/**
 * Submits the default composition at 2k and captures the request the provider sent.
 */
const submission = submissionAt('2k');

/**
 * Downloads a result image through a fetch stub and returns the request options it received.
 */
const downloadOptions = Effect.gen(function* () {
  const fetch = respondWith(tinyImage);
  const generator = yield* generatorWith(fetch);
  yield* generator.download(RESULT_URL);

  return firstRequest(fetch).init ?? {};
});

/**
 * Submits a bare prompt through the given fetch stub and returns the provider outcome.
 */
const submitPrompt = Effect.fnUntraced(function* (fetch: FetchStub) {
  const generator = yield* generatorWith(fetch);

  return yield* generator.submit(
    {
      images: {},
      prompt: CAPTION,
      resolution: '2k',
    },
    TEST_KEY,
  );
});

describe('BFL image generator', () => {
  it.effect('submits images to the FLUX 3 Image endpoint', () => {
    return Effect.gen(function* () {
      const { url } = yield* submission;

      assert.strictEqual(url, BFL_SUBMIT_URL);
    });
  });

  it.effect.each(
    Array.map(RESOLUTIONS, (resolution) => {
      return {
        resolution,
      };
    }),
  )('requests the $resolution resolution class unchanged', ({ resolution }) => {
    return Effect.gen(function* () {
      const { payload } = yield* submissionAt(resolution);

      assert.strictEqual(payload.resolution, resolution);
    });
  });

  it.effect('requests automatic aspect ratio', () => {
    return Effect.gen(function* () {
      const { payload } = yield* submission;

      assert.strictEqual(payload.aspect_ratio, 'auto');
    });
  });

  it.effect('orders the scene before the identity reference', () => {
    return Effect.gen(function* () {
      const { payload } = yield* submission;

      assert.deepStrictEqual(payload.images, [SCENE, PERSON]);
    });
  });

  it.effect('sends the redacted key value in the x-key header', () => {
    return Effect.gen(function* () {
      const { init } = yield* submission;

      assert.strictEqual(new Headers(init?.headers).get('x-key'), 'test-key');
    });
  });

  it.effect('uses manual redirects for paid submissions', () => {
    return Effect.gen(function* () {
      const { init } = yield* submission;

      assert.strictEqual(init?.redirect, 'manual');
    });
  });

  it.effect.each([
    {
      case: 'without a cost',
      cost: {},
      expected: Option.none(),
    },
    {
      case: 'with a null cost',
      cost: {
        cost: null,
      },
      expected: Option.none(),
    },
    {
      case: 'with a cost',
      cost: {
        cost: 0.04,
      },
      expected: Option.some(0.04),
    },
  ])('reads an accepted submission $case as a pending job under its BFL id', ({ cost, expected }) => {
    const fetch = respondWith(() => {
      return Response.json({
        id: 'bfl-test',
        polling_url: BFL_POLL_URL,
        ...cost,
      });
    });

    return Effect.gen(function* () {
      const outcome = yield* submitPrompt(fetch);

      assert.deepStrictEqual(outcome, {
        bflId: 'bfl-test',
        cost: expected,
        pollingUrl: BFL_POLL_URL,
        status: 'Pending',
      });
    });
  });

  it.effect.each([
    {
      case: 'without progress',
      expected: Option.none(),
      progress: {},
    },
    {
      case: 'with a null progress',
      expected: Option.none(),
      progress: {
        progress: null,
      },
    },
    {
      case: 'with a progress',
      expected: Option.some(0.4),
      progress: {
        progress: 0.4,
      },
    },
  ])('reads a status answer $case', ({ expected, progress }) => {
    const fetch = respondWith(() => {
      return Response.json({
        status: 'Pending',
        ...progress,
      });
    });

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      const observation = yield* generator.poll(BFL_POLL_URL, TEST_KEY);

      assert.deepStrictEqual(observation.progress, expected);
    });
  });

  it.effect('rejects a credential-verification redirect', () => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(respondWith(untrustedRedirect));

      const failure = yield* Effect.flip(generator.verify(TEST_KEY));

      assert.match(failure.message, /unexpected redirect/u);
    });
  });

  it.effect('does not send a second request after a credential redirect', () => {
    const fetch = respondWith(untrustedRedirect);

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      yield* Effect.flip(generator.verify(TEST_KEY));

      assert.lengthOf(recordedCalls(fetch), 1);
    });
  });

  it.effect('does not send the BFL key to the image download host', () => {
    return Effect.gen(function* () {
      const { headers } = yield* downloadOptions;

      assert.deepStrictEqual(Array.fromIterable(new Headers(headers).keys()), []);
    });
  });

  it.effect('uses manual redirects for image downloads', () => {
    return Effect.gen(function* () {
      const { redirect } = yield* downloadOptions;

      assert.strictEqual(redirect, 'manual');
    });
  });

  it.live('retries an unavailable key verification', () => {
    const fetch = unavailableOnce(
      Response.json({
        credits: 1,
      }),
    );

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      yield* generator.verify(TEST_KEY);

      assert.lengthOf(recordedCalls(fetch), 2);
    });
  });

  it.live('retries an unavailable result download', () => {
    const fetch = unavailableOnce(tinyImage());

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      yield* generator.download(RESULT_URL);

      assert.lengthOf(recordedCalls(fetch), 2);
    });
  });

  it.effect('never retries a paid submission', () => {
    const fetch = unavailableOnce(acceptedSubmission());

    return Effect.gen(function* () {
      const outcome = yield* submitPrompt(fetch);

      assert.strictEqual(outcome.status, 'Rejected');
      assert.lengthOf(recordedCalls(fetch), 1);
    });
  });
});
