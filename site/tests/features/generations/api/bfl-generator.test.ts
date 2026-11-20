import { describe, it } from '@effect/vitest';
import { assertMatch, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, Option, Record, Redacted, Result, Schema } from 'effect';
import { vi } from 'vite-plus/test';

import { acceptedSubmission, BFL_POLL_URL, BFL_SUBMIT_URL, imageResponse, untrustedRedirect } from '#tests/helpers/bfl-api.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { bodyText, respondWith } from '#tests/helpers/fetch-stub.ts';
import { type Fetcher, stubClient } from '#tests/helpers/http-client-stub.ts';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';
import { requireReplacementLayout } from '@/features/drafts/model/replacement-layout';
import { type Resolution, RESOLUTIONS } from '@/features/drafts/model/resolution';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { BflSubmissionBodySchema } from '@/features/generations/api/bfl-requests';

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
  return new Response(null, { status: 503 });
};

/**
 * Fetch stub that answers the first request as unavailable and the next one with the given response.
 */
const unavailableOnce = (response: Response) => {
  return vi.fn<Fetcher>().mockResolvedValueOnce(unavailable()).mockResolvedValue(response);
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
 * Submits the default composition at a resolution class and captures the request the provider sent.
 */
const submissionAt = Effect.fn('submissionAt')(function* (resolution: Resolution) {
  const fetch = respondWith(acceptedSubmission);
  yield* new BflImageGenerator(stubClient(fetch)).submit(
    {
      // The provider encodes images in insertion order, so the scene must be inserted first.
      images: Record.fromEntries([
        ['scene', storedReference('scene', SCENE)],
        ['person', storedReference('person', PERSON)],
      ]),
      prompt: Result.getOrThrow(requireReplacementLayout({ boxes: layout(), prompt: CAPTION, referenceImages: referenceImagesOf({ references: [] }) })).toPrompt(),
      resolution,
    },
    TEST_KEY,
  );
  const [url, options] = Option.getOrThrow(Array.head(fetch.mock.calls));
  const payload = yield* decodeSubmission(bodyText(options?.body));

  return { options, payload, url: new Request(url).url };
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
  yield* new BflImageGenerator(stubClient(fetch)).download(RESULT_URL);

  const [, options] = Option.getOrThrow(Array.head(fetch.mock.calls));

  return options ?? {};
});

describe('BFL request contract', () => {
  it.effect('submits images to the FLUX 3 Image endpoint', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).url, BFL_SUBMIT_URL);
    });
  });

  it.effect.each(RESOLUTIONS)('requests the %s resolution class unchanged', (resolution) => {
    return Effect.gen(function* () {
      strictEqual((yield* submissionAt(resolution)).payload.resolution, resolution);
    });
  });

  it.effect('requests automatic aspect ratio', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).payload.aspect_ratio, 'auto');
    });
  });

  it.effect('orders the scene before the identity reference', () => {
    return Effect.gen(function* () {
      deepStrictEqual((yield* submission).payload.images, [SCENE, PERSON]);
    });
  });

  it.effect('sends the redacted key value in the x-key header', () => {
    return Effect.gen(function* () {
      strictEqual(new Headers((yield* submission).options?.headers).get('x-key'), 'test-key');
    });
  });

  it.effect('uses manual redirects for paid submissions', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).options?.redirect, 'manual');
    });
  });
});

describe('BFL response contract', () => {
  it.effect.each([
    ['without a cost', {}, Option.none()],
    ['with a null cost', { cost: null }, Option.none()],
    ['with a cost', { cost: 0.04 }, Option.some(0.04)],
  ] as const)('reads an accepted submission %s as a pending job under its BFL id', ([, cost, expected]) => {
    const fetch = respondWith(() => {
      return Response.json({ id: 'bfl-test', polling_url: BFL_POLL_URL, ...cost });
    });

    return Effect.gen(function* () {
      const outcome = yield* new BflImageGenerator(stubClient(fetch)).submit({ images: {}, prompt: CAPTION, resolution: '2k' }, TEST_KEY);
      deepStrictEqual(outcome, { bflId: 'bfl-test', cost: expected, pollingUrl: BFL_POLL_URL, status: 'Pending' });
    });
  });

  it.effect.each([
    ['without progress', {}, Option.none()],
    ['with a null progress', { progress: null }, Option.none()],
    ['with a progress', { progress: 0.4 }, Option.some(0.4)],
  ] as const)('reads a status answer %s', ([, progress, expected]) => {
    const fetch = respondWith(() => {
      return Response.json({ status: 'Pending', ...progress });
    });

    return Effect.gen(function* () {
      const observation = yield* new BflImageGenerator(stubClient(fetch)).poll(BFL_POLL_URL, TEST_KEY);
      deepStrictEqual(observation.progress, expected);
    });
  });
});

describe('BFL download security', () => {
  it.effect('rejects a credential-verification redirect', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new BflImageGenerator(stubClient(respondWith(untrustedRedirect))).verify(TEST_KEY));
      assertMatch(failure.message, /unexpected redirect/u);
    });
  });

  it.effect('does not send a second request after a credential redirect', () => {
    const fetch = respondWith(untrustedRedirect);

    return Effect.gen(function* () {
      yield* Effect.flip(new BflImageGenerator(stubClient(fetch)).verify(TEST_KEY));
      strictEqual(fetch.mock.calls.length, 1);
    });
  });

  it.effect('does not send the BFL key to the image download host', () => {
    return Effect.gen(function* () {
      deepStrictEqual(Array.fromIterable(new Headers((yield* downloadOptions).headers).keys()), []);
    });
  });

  it.effect('uses manual redirects for image downloads', () => {
    return Effect.gen(function* () {
      strictEqual((yield* downloadOptions).redirect, 'manual');
    });
  });
});

describe('BFL transient failures', () => {
  it.live('retries an unavailable key verification', () => {
    const fetch = unavailableOnce(Response.json({ credits: 1 }));

    return Effect.gen(function* () {
      yield* new BflImageGenerator(stubClient(fetch)).verify(TEST_KEY);
      strictEqual(fetch.mock.calls.length, 2);
    });
  });

  it.live('retries an unavailable result download', () => {
    const fetch = unavailableOnce(tinyImage());

    return Effect.gen(function* () {
      yield* new BflImageGenerator(stubClient(fetch)).download(RESULT_URL);
      strictEqual(fetch.mock.calls.length, 2);
    });
  });

  it.effect('never retries a paid submission', () => {
    const fetch = unavailableOnce(acceptedSubmission());

    return Effect.gen(function* () {
      const outcome = yield* new BflImageGenerator(stubClient(fetch)).submit({ images: {}, prompt: CAPTION, resolution: '2k' }, TEST_KEY);
      strictEqual(outcome.status, 'Rejected');
      strictEqual(fetch.mock.calls.length, 1);
    });
  });
});
