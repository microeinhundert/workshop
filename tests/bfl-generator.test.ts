import { describe, it } from '@effect/vitest';
import { assertMatch, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Effect, Result } from 'effect';

import { ReplacementLayout } from '@/features/drafts/model/layout';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import type { GenerationImages } from '@/shared/model/ports';

import { CAPTION, layout } from './helpers/images.ts';
import { acceptedSubmission, BFL_SUBMIT_URL, imageResponse, respondWith, untrustedRedirect } from './helpers/provider.ts';

/**
 * Scene bytes of the submitted composition.
 */
const SCENE = new Uint8Array([1, 2, 3]);

/**
 * Identity bytes of the submitted composition.
 */
const PERSON = new Uint8Array([4, 5, 6]);

/**
 * Delivery URL the download tests fetch.
 */
const RESULT_URL = 'https://delivery.bfl.ai/result.png';

/**
 * Stored reference image whose bytes the provider reads.
 */
const storedBytes = (bytes: Uint8Array) => {
  return {
    asset: {
      readBytes: () => {
        return Effect.succeed(bytes);
      },
    },
  };
};

/**
 * One-byte image as the delivery host serves it.
 */
const tinyImage = () => {
  return imageResponse(new Uint8Array([1]));
};

/**
 * Submits the default composition and captures the request the provider sent.
 */
const submission = Effect.gen(function* () {
  const fetch = respondWith(acceptedSubmission);
  yield* new BflImageGenerator(fetch).submit(
    {
      // The provider encodes images in insertion order, so the scene must be inserted first.
      images: Object.fromEntries([
        ['scene', storedBytes(SCENE)],
        ['person', storedBytes(PERSON)],
      ]) as unknown as GenerationImages,
      prompt: Result.getOrThrow(ReplacementLayout.make({ boxes: layout(), prompt: CAPTION })).toPrompt(),
    },
    'test-key',
  );
  const [url, options] = fetch.mock.calls[0];

  return { options, payload: JSON.parse(options?.body as string), url: new Request(url).url };
});

/**
 * Downloads a result image through a fetch stub and returns the request options it received.
 */
const downloadOptions = Effect.gen(function* () {
  const fetch = respondWith(tinyImage);
  yield* new BflImageGenerator(fetch).download(RESULT_URL);

  return fetch.mock.calls[0][1] ?? {};
});

describe('BFL request contract', () => {
  it.effect('submits images to the FLUX 3 Image endpoint', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).url, BFL_SUBMIT_URL);
    });
  });

  it.effect('requests 2k resolution', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).payload.resolution, '2k');
    });
  });

  it.effect('requests automatic aspect ratio', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).payload.aspect_ratio, 'auto');
    });
  });

  it.effect('orders the scene before the identity reference', () => {
    return Effect.gen(function* () {
      deepStrictEqual((yield* submission).payload.images, [Buffer.from(SCENE).toString('base64'), Buffer.from(PERSON).toString('base64')]);
    });
  });

  it.effect('uses manual redirects for paid submissions', () => {
    return Effect.gen(function* () {
      strictEqual((yield* submission).options?.redirect, 'manual');
    });
  });

  it.effect('includes structured bounding-box rows in the prompt', () => {
    return Effect.gen(function* () {
      deepStrictEqual(JSON.parse((yield* submission).payload.prompt.split('\n').at(-1)), layout());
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
      const failure = yield* Effect.flip(new BflImageGenerator(respondWith(untrustedRedirect)).verify('test-key'));
      assertMatch(failure.message, /unexpected redirect/u);
    });
  });

  it.effect('does not send a second request after a credential redirect', () => {
    const fetch = respondWith(untrustedRedirect);

    return Effect.gen(function* () {
      yield* Effect.flip(new BflImageGenerator(fetch).verify('test-key'));
      strictEqual(fetch.mock.calls.length, 1);
    });
  });

  it.effect('does not send the BFL key to the image download host', () => {
    return Effect.gen(function* () {
      deepStrictEqual(Object.keys((yield* downloadOptions).headers ?? {}), []);
    });
  });

  it.effect('uses manual redirects for image downloads', () => {
    return Effect.gen(function* () {
      strictEqual((yield* downloadOptions).redirect, 'manual');
    });
  });
});
