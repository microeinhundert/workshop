import { DateTime, Option } from 'effect';

import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { GroupCardSchema, SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What a test sets of a saved image's card: the day it was made, why it failed, its status and its prompt.
 */
interface ImageCardOptions {
  readonly created?: string;
  readonly error?: string;
  readonly prompt?: string;
  readonly status?: typeof GenerationStatusSchema.Type;
}

/**
 * The card of a saved image of the draft `draft`, with its preview and its page, ready unless told otherwise.
 */
export const imageCard = (requestId: string, options: ImageCardOptions = {}) => {
  return SingleCardSchema.make({
    created: DateTime.makeUnsafe(options.created ?? '2026-11-18'),
    draftId: DraftIdSchema.make('draft'),
    error: Option.fromUndefinedOr(options.error),
    imageUrl: `/image/draft/${requestId}`,
    input: {
      prompt: options.prompt ?? `A composition called ${requestId}`,
    },
    kind: 'single',
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: options.status ?? 'Ready',
    viewUrl: `/results/draft/${requestId}`,
  });
};

/**
 * The card of a four-image group of the draft `draft` with the given number of images ready, generating while some
 * are not.
 */
export const groupCard = (requestId: string, ready = 4) => {
  return GroupCardSchema.make({
    count: 4,
    counts: {
      active: 4 - ready,
      deleted: 0,
      failed: 0,
      ready,
      unknown: 0,
    },
    coverRequestId: Option.some(RequestIdSchema.make(`${requestId}-1`)),
    created: DateTime.makeUnsafe('2026-11-18'),
    draftId: DraftIdSchema.make('draft'),
    input: {
      prompt: 'A person in the scene',
    },
    kind: 'group',
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: ready === 4 ? 'Ready' : 'Generating',
    viewUrl: `/groups/draft/${requestId}`,
  });
};
