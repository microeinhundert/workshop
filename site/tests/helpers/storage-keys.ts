import { Composition } from '@/features/drafts/model/composition';
import { Generation } from '@/features/generations/model/generation';
import { withWireRef } from '@/shared/model/identity';

import { OWNER, type WireRef } from './addresses.ts';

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
  return { key: jobKey(ref, owner), schema: withWireRef(Generation) };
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
