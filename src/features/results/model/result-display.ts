import { Function, Number, Option, Record } from 'effect';

import type { PromptDetails } from '@/shared/model/view-models';

/**
 * Bytes in a kilobyte, used to label small downloads.
 */
const BYTES_PER_KILOBYTE = 1024;

/**
 * Bytes in a megabyte, used to label downloads of at least one megabyte.
 */
const BYTES_PER_MEGABYTE = 1_048_576;

/**
 * Display names of the image formats a result can have.
 */
const FORMAT_NAMES: Record.ReadonlyRecord<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

/**
 * Explains where the shown prompt comes from; a deleted version no longer has one.
 */
export const PROMPT_NOTES: Record.ReadonlyRecord<PromptDetails['source'], string> = {
  submitted: 'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
  unavailable: 'This version does not include a saved generation prompt.',
};

/**
 * The display name of an image MIME type, or `image` for an unknown type.
 */
export const formatName = (mime: string) => {
  return Option.getOrElse(Record.get(FORMAT_NAMES, mime), Function.constant('image'));
};

/**
 * A human-readable file size, rounded up to whole kilobytes below one megabyte.
 */
export const formatSize = (sizeBytes: number) => {
  if (sizeBytes >= BYTES_PER_MEGABYTE) {
    return `${(sizeBytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
  }

  return `${Number.max(1, Math.ceil(sizeBytes / BYTES_PER_KILOBYTE))} KB`;
};

/**
 * The `sizes` of a result preview at desktop widths: the content column next to a navigation rail of the given
 * width, capped by 75% of the viewport height at the image's aspect ratio and by its native width.
 */
const desktopPreviewSize = (rail: number, width: number, aspect: number) => {
  return `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * aspect).toFixed(3)}vh, ${width}px)`;
};

/**
 * The responsive `sizes` attribute of a result preview: the preview fills the content column, capped by the viewport
 * height at the image's aspect ratio and by its native width, on phones, beside the compact rail and beside the
 * full rail.
 */
export const previewSizes = (width: number, height: number) => {
  const aspect = width / height;
  const phone = `min(calc(100vw - 70px), ${(65 * aspect).toFixed(3)}vh, ${width}px)`;

  return `(max-width: 760px) ${phone}, (max-width: 1100px) ${desktopPreviewSize(195, width, aspect)}, ${desktopPreviewSize(224, width, aspect)}`;
};
