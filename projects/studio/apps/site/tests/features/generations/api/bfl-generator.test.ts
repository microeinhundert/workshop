import { assert, describe, it } from '@effect/vitest';
import { bodyText, type FetchStub, firstRequest, recordedCalls, respondWith } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Record, Result, Schema } from 'effect';

import { referenceImagesOf } from '#src/features/drafts/model/reference-images.ts';
import { requireReplacementLayout } from '#src/features/drafts/model/replacement-layout.ts';
import { type Resolution, ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { BflSubmissionBodySchema } from '#src/features/generations/api/bfl-requests.ts';
import { POLL_REQUEST_TIMEOUT } from '#src/features/generations/model/polling-policy.ts';
import { BflJobIdSchema, BflPollingUrlSchema } from '#src/features/generations/model/provider-outcome.ts';
import { ImageIdSchema } from '#src/shared/model/identifiers.ts';
import { generatorWith, TEST_KEY, unavailableOnce } from '#tests/helpers/bfl-adapter.ts';
import { acceptedSubmission, BFL_POLL_URL, BFL_SUBMIT_URL } from '#tests/helpers/bfl-api.ts';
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
 * Decodes the JSON body of a BFL submission through the adapter's wire schema.
 */
const decodeSubmission = Schema.decodeUnknownEffect(Schema.fromJsonString(BflSubmissionBodySchema));

/**
 * A box of FLUX 3.1 Image's `bounding_boxes` as BFL documents it: `[y_min, x_min, y_max, x_max]` in fractions.
 */
const WireBoxSchema = Schema.Tuple([Schema.Finite, Schema.Finite, Schema.Finite, Schema.Finite]);

/**
 * Decodes the `bounding_boxes` of a submission body under the key names BFL documents.
 */
const decodeWireBoxes = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      bounding_boxes: Schema.Array(
        Schema.Struct({
          desc: Schema.String,
          from: Schema.String,
          id: Schema.String,
          src_bbox: Schema.optionalKey(WireBoxSchema),
          tgt_bbox: Schema.NullOr(WireBoxSchema),
        }),
      ),
    }),
  ),
);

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
    id: ImageIdSchema.make(id),
  };
};

/**
 * Submits the default composition at a resolution class and captures the request the provider sent.
 */
const submissionAt = Effect.fn('submissionAt')(function* (resolution: Resolution) {
  const fetch = respondWith(acceptedSubmission);
  const generator = yield* generatorWith(fetch);

  const replacement = Result.getOrThrow(
    requireReplacementLayout({
      boxes: layout(),
      prompt: CAPTION,
      referenceImages: referenceImagesOf({
        references: [],
      }),
    }),
  );

  yield* generator.submit(
    {
      boundingBoxes: replacement.boundingBoxes,
      // The provider encodes images in insertion order, so the scene must be inserted first.
      images: Record.fromEntries([
        ['scene', storedReference('scene', SCENE)],
        ['person', storedReference('person', PERSON)],
      ]),
      prompt: replacement.toPrompt('visible'),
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
 * Submits a bare prompt through the given fetch stub and returns the provider outcome.
 */
const submitPrompt = Effect.fnUntraced(function* (fetch: FetchStub) {
  const generator = yield* generatorWith(fetch);

  return yield* generator.submit(
    {
      boundingBoxes: [],
      images: {},
      prompt: CAPTION,
      resolution: '2k',
    },
    TEST_KEY,
  );
});

describe('BFL image generator', () => {
  it.effect('submits images to the FLUX 3.1 Image endpoint', () => {
    return Effect.gen(function* () {
      const { url } = yield* submission;

      assert.strictEqual(url, BFL_SUBMIT_URL);
    });
  });

  it.effect.each(
    Array.map(ResolutionSchema.literals, (resolution) => {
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

  it.effect('sends the layout rows as bounding boxes on fractions of the image', () => {
    return Effect.gen(function* () {
      const { init } = yield* submission;
      const wire = yield* decodeWireBoxes(bodyText(init?.body));

      assert.deepStrictEqual(wire.bounding_boxes, [
        {
          desc: 'The reference person wearing a blue jacket',
          from: 'ref_image_1',
          id: 'person_1',
          src_bbox: [0.05, 0.1, 0.95, 0.9],
          tgt_bbox: [0.1, 0.3, 0.9, 0.7],
        },
        {
          desc: 'Hair hanging to the knees behind the shoulders',
          from: 'target',
          id: 'hair_1',
          tgt_bbox: [0.15, 0.33, 0.85, 0.68],
        },
      ]);
    });
  });

  it.effect('turns web grounding off', () => {
    return Effect.gen(function* () {
      const { payload } = yield* submission;

      assert.strictEqual(payload.grounding, 'off');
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
        bflId: BflJobIdSchema.make('bfl-test'),
        cost: expected,
        pollingUrl: BflPollingUrlSchema.make(BFL_POLL_URL),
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

      const observation = yield* generator.poll(BflPollingUrlSchema.make(BFL_POLL_URL), TEST_KEY, POLL_REQUEST_TIMEOUT);

      assert.deepStrictEqual(observation.progress, expected);
    });
  });

  it.effect('never retries a paid submission', () => {
    const fetch = unavailableOnce(acceptedSubmission());

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(submitPrompt(fetch));

      assert.strictEqual(failure.reason._tag, 'BflRequestFailed');
      assert.lengthOf(recordedCalls(fetch), 1);
    });
  });
});
