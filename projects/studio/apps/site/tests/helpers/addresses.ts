import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Schema } from 'effect';

import { DraftIdSchema, GenerationRefSchema, RequestIdSchema, UserIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Signed-in user every fixture request acts as unless a test names another.
 */
export const OWNER = UserIdSchema.make('alice');

/**
 * Origin the Studio fixture serves requests from.
 */
export const ORIGIN = 'https://test.example';

/**
 * Wire-format reference to one generation, as tools, routes and stored records name it.
 * It is a JSON object, so it can be sent as tool arguments as is.
 */
export type WireRef = typeof GenerationRefSchema.Encoded & WireArguments;

/**
 * Decodes a wire-format reference into the generation reference that RPCs and use cases take.
 */
export const decodeRef = Schema.decodeEffect(GenerationRefSchema);

/**
 * Studio path of a generation under one route, such as `results`, `image` or `download`.
 */
export const generationPath = (route: string, ref: WireRef) => {
  return `/${route}/${ref.draftId}/${ref.requestId}`;
};

/**
 * Absolute URL of a generation's detail page.
 */
export const viewUrl = (ref: WireRef) => {
  return ORIGIN + generationPath('results', ref);
};

/**
 * Validated reference to a generation of the fixture user, from known-good test identifiers.
 */
export const generationRef = (draftId: string, requestId: string) => {
  return GenerationRefSchema.make({
    draftId: DraftIdSchema.make(draftId),
    requestId: RequestIdSchema.make(requestId),
  });
};
