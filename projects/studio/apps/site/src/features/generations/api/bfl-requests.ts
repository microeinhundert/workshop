import { Effect, Record, type Redacted, Schema } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { FluxBoundingBoxSchema } from '#src/features/drafts/model/flux-bounding-boxes.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { keyHeader } from '#src/features/generations/api/bfl-key-header.ts';
import type { GenerationImages, SubmissionInput } from '#src/features/generations/model/image-generator.ts';
import { BflError, BflNotSent } from '#src/shared/model/bfl-failures.ts';

/**
 * BFL endpoint that accepts new image generations.
 */
const SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3.1-image';

/**
 * An element of the layout under the key names FLUX 3.1 Image reads: `src_bbox` and `tgt_bbox`.
 */
const BflBoundingBoxSchema = FluxBoundingBoxSchema.pipe(
  Schema.encodeKeys({
    sourceBox: 'src_bbox',
    targetBox: 'tgt_bbox',
  }),
);

/**
 * The JSON body of a submission; reference images travel as base64 in insertion order, and the layout as the bounding
 * boxes the prompt cites. Studio always lets BFL pick the aspect ratio and never grounds a prompt, so both settings
 * are filled in on construction.
 */
export const BflSubmissionBodySchema = Schema.Struct({
  aspect_ratio: Schema.Literal('auto').pipe(Schema.withConstructorDefault(Effect.succeed('auto'))),
  bounding_boxes: Schema.Array(BflBoundingBoxSchema),
  grounding: Schema.Literal('off').pipe(Schema.withConstructorDefault(Effect.succeed('off'))),
  images: Schema.Array(Schema.Uint8ArrayFromBase64),
  prompt: Schema.String,
  resolution: ResolutionSchema,
});

/**
 * One reference image passed to a submission.
 */
type GenerationImage = GenerationImages[string];

/**
 * Reads the bytes of a reference image.
 */
const imageBytes = (image: GenerationImage) => {
  return image.asset.readBytes;
};

/**
 * Encodes a submission as the JSON body of a request.
 */
const withSubmissionBody = HttpClientRequest.schemaBodyJson(BflSubmissionBodySchema);

/**
 * The failure of a submission request that could not be built, before anything was sent.
 */
const notSent = (cause: unknown) => {
  return BflError.make({
    cause,
    message: 'Could not build the BFL submission; nothing was sent',
    reason: BflNotSent.make(),
  });
};

/**
 * Reads and encodes the reference images and builds the authenticated submission request; a failure to do so is a
 * `BflNotSent` failure.
 */
export const submissionRequest = Effect.fnUntraced(function* ({ boundingBoxes, images, prompt, resolution }: SubmissionInput, key: Redacted.Redacted) {
  const references = yield* Effect.forEach(Record.values(images), imageBytes, {
    concurrency: 1,
  });

  return yield* HttpClientRequest.post(SUBMIT_URL, {
    headers: keyHeader(key),
  }).pipe(
    withSubmissionBody(
      BflSubmissionBodySchema.make({
        bounding_boxes: boundingBoxes,
        images: references,
        prompt,
        resolution,
      }),
    ),
  );
}, Effect.mapError(notSent));
