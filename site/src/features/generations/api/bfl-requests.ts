import { Effect, Record, Redacted, Schema } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { type Resolution, ResolutionSchema } from '@/features/drafts/model/composition-settings';
import type { GenerationImages } from '@/features/generations/model/image-generator';
import { BflError, BflRequestFailed } from '@/shared/model/errors';

/**
 * BFL endpoint that accepts new image generations.
 */
const SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';

/**
 * The JSON body of a submission; reference images travel as base64 in insertion order.
 */
export const BflSubmissionBodySchema = Schema.Struct({
  aspect_ratio: Schema.Literal('auto'),
  grounding: Schema.Literal(false),
  images: Schema.Array(Schema.Uint8ArrayFromBase64),
  prompt: Schema.String,
  resolution: ResolutionSchema,
});

/**
 * One reference image passed to a submission.
 */
type GenerationImage = GenerationImages[string];

/**
 * The prompt, reference images and resolution of one BFL submission.
 */
export interface SubmissionInput {
  readonly images: GenerationImages;
  readonly prompt: string;
  readonly resolution: Resolution;
}

/**
 * The header that authenticates a BFL call; the only place the redacted key is unwrapped.
 */
export const keyHeader = (key: Redacted.Redacted) => {
  return { 'x-key': Redacted.value(key) };
};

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
    HttpClientRequest.schemaBodyJson(BflSubmissionBodySchema)({ aspect_ratio: 'auto', grounding: false, images: references, prompt, resolution }),
    Effect.mapError((cause) => {
      return BflError.make({ cause, message: 'Could not encode BFL submission', reason: BflRequestFailed.make() });
    }),
  );
});
