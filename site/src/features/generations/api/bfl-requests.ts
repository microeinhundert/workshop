import { Effect, Record, type Redacted, Schema } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { ResolutionSchema } from '@/features/drafts/model/resolution';
import { keyHeader } from '@/features/generations/api/bfl-key-header';
import type { GenerationImages, SubmissionInput } from '@/features/generations/model/image-generator';
import { BflError, BflRequestFailed } from '@/shared/model/bfl-errors';

/**
 * BFL endpoint that accepts new image generations.
 */
const SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';

/**
 * The JSON body of a submission; reference images travel as base64 in insertion order. Studio always lets BFL pick
 * the aspect ratio and never grounds a prompt, so both settings are filled in on construction.
 */
export const BflSubmissionBodySchema = Schema.Struct({
  aspect_ratio: Schema.Literal('auto').pipe(Schema.withConstructorDefault(Effect.succeed('auto'))),
  grounding: Schema.Literal(false).pipe(Schema.withConstructorDefault(Effect.succeed(false))),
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
 * Encodes the reference images and builds the authenticated submission request.
 */
export const submissionRequest = Effect.fnUntraced(function* ({ images, prompt, resolution }: SubmissionInput, key: Redacted.Redacted) {
  const references = yield* Effect.forEach(Record.values(images), imageBytes, { concurrency: 1 });

  return yield* HttpClientRequest.post(SUBMIT_URL, { headers: keyHeader(key) }).pipe(
    HttpClientRequest.schemaBodyJson(BflSubmissionBodySchema)(BflSubmissionBodySchema.make({ images: references, prompt, resolution })),
    Effect.mapError((cause) => {
      return BflError.make({ cause, message: 'Could not encode BFL submission', reason: BflRequestFailed.make() });
    }),
  );
});
