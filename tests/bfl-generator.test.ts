import { describe, it } from '@effect/vitest';
import { assertMatch, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Array, Effect, Option, Record, Redacted, Result, Schema, String } from 'effect';
import { vi } from 'vite-plus/test';

import { requireReplacementLayout } from '@/features/drafts/model/layout';
import { BflImageGenerator, BflSubmissionBodySchema } from '@/features/generations/api/bfl-generator';
import { type Resolution, RESOLUTIONS } from '@/shared/model/schemas';

import { type Fetcher, stubClient } from './helpers/http-client.ts';
import { CAPTION, layout } from './helpers/images.ts';
import { acceptedSubmission, BFL_SUBMIT_URL, bodyText, imageResponse, respondWith, untrustedRedirect } from './helpers/provider.ts';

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
 * Bounding box of a layout row as the prompt carries it.
 */
const BoundingBoxJson = Schema.NullOr(Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]));

/**
 * Structured layout rows on the last line of the submitted prompt.
 */
const decodeLayoutRows = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        desc: Schema.String,
        from: Schema.NullOr(Schema.String),
        id: Schema.String,
        src_bbox: BoundingBoxJson,
        tgt_bbox: BoundingBoxJson,
      }),
    ),
  ),
);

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
 * Last line of a prompt, which carries the structured layout rows.
 */
const lastLine = (prompt: string) => {
  return Option.getOrThrow(Array.last(String.split(prompt, '\n')));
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
      prompt: Result.getOrThrow(requireReplacementLayout({ boxes: layout(), prompt: CAPTION, references: [] })).toPrompt(),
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

  it.effect('includes structured bounding-box rows in the prompt', () => {
    return Effect.gen(function* () {
      const rows = yield* decodeLayoutRows(lastLine((yield* submission).payload.prompt));
      deepStrictEqual(rows, layout());
    });
  });

  it.effect('describes the edit without preservation instructions', () => {
    return Effect.gen(function* () {
      strictEqual(/preserv|unchanged|keep the rest/iu.test((yield* submission).payload.prompt), false);
    });
  });

  it.effect('identifies the scene with the image 1 reference label', () => {
    return Effect.gen(function* () {
      assertMatch((yield* submission).payload.prompt, /<ref_image_0> \(image 1\)/u);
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
