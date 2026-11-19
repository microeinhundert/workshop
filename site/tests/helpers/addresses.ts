import { Composition } from '@/features/drafts/model/composition';
import { Generation } from '@/features/generations/model/generation';
import { GenerationRef, IdentifierSchema } from '@/shared/model/identity';

import type { WireArguments } from './wire.ts';

/**
 * Wire-format reference to one generation, as tools, routes and stored records name it.
 * It is a JSON object, so it can be sent as tool arguments as is.
 */
export interface WireRef extends WireArguments {
  readonly draft_id: string;
  readonly request_id: string;
}

/**
 * Signed-in user every fixture request acts as unless a test names another.
 */
export const OWNER = 'alice';

/**
 * Origin the Studio fixture serves requests from.
 */
export const ORIGIN = 'https://test.example';

/**
 * Storage key of a saved draft.
 */
export const draftKey = (draftId: string, owner = OWNER) => {
  return `users/${owner}/drafts/${draftId}`;
};

/**
 * The stored record of a saved draft.
 */
export const draftRecord = (draftId: string, owner = OWNER) => {
  return { key: draftKey(draftId, owner), schema: Composition };
};

/**
 * Storage key of an uploaded reference image.
 */
export const imageKey = (imageId: string, owner = OWNER) => {
  return `users/${owner}/images/${imageId}`;
};

/**
 * Storage key of a generation record.
 */
export const jobKey = (ref: WireRef, owner = OWNER) => {
  return `users/${owner}/jobs/${ref.draft_id}/${ref.request_id}`;
};

/**
 * The stored record of an individual generation.
 */
export const jobRecord = (ref: WireRef, owner = OWNER) => {
  return { key: jobKey(ref, owner), schema: Generation };
};

/**
 * Storage key of a generation's original result image.
 */
export const resultKey = (ref: WireRef, owner = OWNER) => {
  return `users/${owner}/results/${ref.draft_id}/${ref.request_id}`;
};

/**
 * Storage prefix shared by every cached preview of a generation.
 */
export const previewPrefix = (ref: WireRef, owner = OWNER) => {
  return `users/${owner}/previews/${ref.draft_id}/${ref.request_id}/`;
};

/**
 * Studio path of a generation under one route, such as `results`, `image` or `download`.
 */
export const generationPath = (route: string, ref: WireRef) => {
  return `/${route}/${ref.draft_id}/${ref.request_id}`;
};

/**
 * Native form action that deletes a generation.
 */
export const deletionPath = (ref: WireRef) => {
  return `${generationPath('actions/generations', ref)}/delete`;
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
  return GenerationRef.make({ draftId: IdentifierSchema.make(draftId), requestId: IdentifierSchema.make(requestId) });
};
