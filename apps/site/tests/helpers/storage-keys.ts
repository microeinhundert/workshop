import { OWNER, type WireRef } from '#tests/helpers/addresses.ts';

/**
 * Storage key of a saved draft.
 */
export const draftKey = (draftId: string, owner = OWNER) => {
  return `users/${owner}/drafts/${draftId}`;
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
  return `users/${owner}/jobs/${ref.draftId}/${ref.requestId}`;
};

/**
 * Storage key of a generation's original result image.
 */
export const resultKey = (ref: WireRef, owner = OWNER) => {
  return `users/${owner}/results/${ref.draftId}/${ref.requestId}`;
};

/**
 * Storage prefix shared by every cached preview of a generation.
 */
export const previewPrefix = (ref: WireRef, owner = OWNER) => {
  return `users/${owner}/previews/${ref.draftId}/${ref.requestId}/`;
};
