import { Number, type Option, pipe, String } from 'effect';

/**
 * The roles of the primary images in generation order: the scene is image 1, the person image 2. Optional references
 * follow them and cannot use their names as keys.
 */
export const PRIMARY_ROLES = ['scene', 'person'] as const;

/**
 * Number of image slots the primary roles occupy ahead of optional references.
 */
export const PRIMARY_IMAGE_COUNT = PRIMARY_ROLES.length;

/**
 * The prefix of the tags that cite attached images by zero-based position, as in `ref_image_0`.
 */
const REFERENCE_TAG_PREFIX = 'ref_image_';

/**
 * Matches every reference tag cited in a prompt and captures its image index.
 */
export const PROMPT_REFERENCE_PATTERN = /ref_image_(\d+)/gu;

/**
 * Matches the single-digit reference tags a layout row may name as its source image.
 */
export const SOURCE_REFERENCE_PATTERN = /^ref_image_[0-9]$/u;

/**
 * The tag that cites the attached image at a zero-based position.
 */
export const referenceTag = (index: number) => {
  return `${REFERENCE_TAG_PREFIX}${index}`;
};

/**
 * Whether text starts like a reference tag, which keys and element ids may not, so they never read as an image.
 */
export const isReferenceTagLike = String.startsWith(REFERENCE_TAG_PREFIX);

/**
 * The zero-based image index a reference tag cites.
 */
export const taggedImageIndex = (tag: string): Option.Option<number> => {
  return pipe(tag, String.slice(REFERENCE_TAG_PREFIX.length), Number.parse);
};
