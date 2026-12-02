import { OWNER, type WireRef } from '#tests/helpers/addresses.ts';

/**
 * Storage key of an uploaded reference image.
 */
export const imageKey = (imageId: string, owner = OWNER) => {
  return `users/${owner}/images/${imageId}`;
};

/**
 * Storage prefix shared by every cached preview of an uploaded reference image.
 */
export const imagePreviewPrefix = (imageId: string, owner = OWNER) => {
  return `users/${owner}/image-previews/${imageId}/`;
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
