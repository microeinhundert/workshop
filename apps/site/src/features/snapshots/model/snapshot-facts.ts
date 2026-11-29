import { CaptureDateEvidence, type CaptureDatePrecision } from '@studio/image-search/shared/model/capture-date.ts';
import type { SnapshotProviderName } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { PixelSizeSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { DateTime, Function, Number, Option } from 'effect';

/**
 * How a capture date reads at each precision, told in UTC, where its ISO date lies. The formatters are built once,
 * since building one resolves its locale and zone and costs far more than formatting with it.
 */
const CAPTURE_FORMATS: Record<CaptureDatePrecision, Intl.DateTimeFormat> = {
  day: new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
    year: 'numeric',
  }),
  month: new Intl.DateTimeFormat('en-US', {
    month: 'long',
    timeZone: 'UTC',
    year: 'numeric',
  }),
  year: new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
  }),
};

/**
 * The name each provider is shown under.
 */
const PROVIDER_NAMES: Record<SnapshotProviderName, string> = {
  commons: 'Wikimedia Commons',
};

/**
 * How a capture date nobody states reads.
 */
const UNKNOWN_CAPTURE = 'Capture date unknown';

/**
 * Pixels in a megapixel.
 */
const PIXELS_PER_MEGAPIXEL = 1_000_000;

/**
 * The name a snapshot's provider is shown under, as its source.
 */
export const sourceLabel = (provider: SnapshotProviderName) => {
  return PROVIDER_NAMES[provider];
};

/**
 * When a snapshot was taken, as its tile reads it: the date at its precision, or that it is unknown or unclear.
 */
export const captureLabel = (evidence: CaptureDateEvidence) => {
  return CaptureDateEvidence.match(evidence, {
    Conflicting: Function.constant('Capture date unclear'),
    Known: (known) => {
      return Option.match(DateTime.make(known.date), {
        onNone: Function.constant(UNKNOWN_CAPTURE),
        onSome: (date) => {
          return `Taken ${DateTime.formatIntl(date, CAPTURE_FORMATS[known.precision])}`;
        },
      });
    },
    Unknown: Function.constant(UNKNOWN_CAPTURE),
  });
};

/**
 * An original's size in pixels and in megapixels, to one decimal.
 */
export const resolutionLabel = (size: typeof PixelSizeSchema.Type) => {
  const megapixels = Number.round((size.width * size.height) / PIXELS_PER_MEGAPIXEL, 1);

  return `${size.width} × ${size.height} · ${megapixels} MP`;
};
