import { Array, Function, Number, Option, Order, pipe, type Predicate, Result, Schema, String } from 'effect';

import type { AuthenticityStatus } from '#src/shared/model/authenticity.ts';
import type { CameraKind } from '#src/shared/model/camera.ts';
import { type CaptureWindow, requireCaptureInWindow } from '#src/shared/model/capture-window.ts';
import { isLicenceAllowed } from '#src/shared/model/licence.ts';
import type { AspectFilter, AuthenticityFilter, CameraFilter, OrientationFilter, SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import type { PixelSize, Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * The rules that drop a candidate, in the order they are judged, and `unreadable` last: a file the provider reported
 * that could not become a snapshot (no usable size, not an image, no allowed preview), which no filter judges.
 */
export const FilterRuleSchema = Schema.Literals(['capture-date', 'licence', 'resolution', 'orientation', 'aspect', 'camera', 'authenticity', 'unreadable']);

/**
 * A rule that drops a snapshot, as {@link FilterRuleSchema} decodes it.
 */
export type FilterRule = typeof FilterRuleSchema.Type;

/**
 * A snapshot, the filters it is judged by and the capture window.
 */
interface Judgement {
  readonly filters: SnapshotFilters;
  readonly snapshot: Snapshot;
  readonly window: CaptureWindow;
}

/**
 * How near one a ratio of width to height may be for a square.
 */
const SQUARE_TOLERANCE = 0.05;

/**
 * How near an aspect's ratio the original's may be.
 */
const ASPECT_TOLERANCE = 0.03;

/**
 * Pixels in a megapixel.
 */
const PIXELS_PER_MEGAPIXEL = 1_000_000;

/**
 * Whether the original is square: its ratio of width to height within 5% of one.
 */
const isSquare = (size: PixelSize) => {
  return Math.abs(size.width / size.height - 1) <= SQUARE_TOLERANCE;
};

/**
 * Whether the original's long side over its short side is within the tolerance of a ratio, in either orientation.
 */
const isNearRatio = (target: number) => {
  return (size: PixelSize) => {
    return Math.abs(Number.max(size.width, size.height) / Number.min(size.width, size.height) / target - 1) <= ASPECT_TOLERANCE;
  };
};

/**
 * What each orientation holds the original to.
 */
const ORIENTATIONS: Record<OrientationFilter, Predicate.Predicate<PixelSize>> = {
  any: Function.constTrue,
  landscape: (size) => {
    return !isSquare(size) && size.width > size.height;
  },
  portrait: (size) => {
    return !isSquare(size) && size.height > size.width;
  },
  square: isSquare,
};

/**
 * What each aspect holds the original to.
 */
const ASPECTS: Record<AspectFilter, Predicate.Predicate<PixelSize>> = {
  '1:1': isNearRatio(1),
  '3:2': isNearRatio(3 / 2),
  '4:3': isNearRatio(4 / 3),
  '16:9': isNearRatio(16 / 9),
  any: Function.constTrue,
};

/**
 * The device kinds each camera filter accepts; an unknown kind fails a specific kind.
 */
const CAMERA_KINDS: Record<CameraFilter, readonly CameraKind[]> = {
  any: ['camera', 'phone', 'unknown'],
  camera: ['camera'],
  phone: ['phone'],
};

/**
 * The statuses each authenticity filter accepts: never an AI-generated, stylized or heavily processed photograph, and
 * with the strict filter only the creator's own straight out of camera statement.
 */
const AUTHENTICITY_STATUSES: Record<AuthenticityFilter, readonly AuthenticityStatus[]> = {
  reviewable: ['creator-declared-sooc', 'no-guarantee', 'edited', 'unknown'],
  'sooc-declared': ['creator-declared-sooc'],
};

/**
 * Whether the original is large enough, when the filter asks for a size; the preview never counts.
 */
const hasResolution = ({ filters, snapshot }: Judgement) => {
  return Option.match(Option.fromUndefinedOr(filters.minMegapixels), {
    onNone: Function.constTrue,
    onSome: (minMegapixels) => {
      return snapshot.original.width * snapshot.original.height >= minMegapixels * PIXELS_PER_MEGAPIXEL;
    },
  });
};

/**
 * Whether the device's make and model contain the words the filter asks for, in any case, when it asks for any.
 */
const hasCameraModel = ({ filters, snapshot }: Judgement) => {
  return Option.match(Option.fromUndefinedOr(filters.cameraModel), {
    onNone: Function.constTrue,
    onSome: (model) => {
      return pipe(`${snapshot.camera.make ?? ''} ${snapshot.camera.model ?? ''}`, String.toLowerCase, String.includes(String.toLowerCase(model)));
    },
  });
};

/**
 * A rule and what it holds a snapshot to.
 */
interface Rule {
  readonly name: FilterRule;
  readonly passes: Predicate.Predicate<Judgement>;
}

/**
 * The rules, in the order they are judged.
 */
const RULES: readonly Rule[] = [
  {
    name: 'capture-date',
    passes: ({ snapshot, window }) => {
      return Result.isSuccess(requireCaptureInWindow(snapshot.captureDate, window));
    },
  },
  {
    name: 'licence',
    passes: ({ filters, snapshot }) => {
      return isLicenceAllowed(snapshot.licence.kind, filters.licenceMode);
    },
  },
  {
    name: 'resolution',
    passes: hasResolution,
  },
  {
    name: 'orientation',
    passes: ({ filters, snapshot }) => {
      return ORIENTATIONS[filters.orientation](snapshot.original);
    },
  },
  {
    name: 'aspect',
    passes: ({ filters, snapshot }) => {
      return ASPECTS[filters.aspect](snapshot.original);
    },
  },
  {
    name: 'camera',
    passes: (judgement) => {
      return Array.contains(CAMERA_KINDS[judgement.filters.camera], judgement.snapshot.camera.kind) && hasCameraModel(judgement);
    },
  },
  {
    name: 'authenticity',
    passes: ({ filters, snapshot }) => {
      return Array.contains(AUTHENTICITY_STATUSES[filters.authenticity], snapshot.authenticity.status);
    },
  },
];

/**
 * Judges a snapshot against the filters and the capture window: the snapshot itself when every rule passes, or the
 * first rule, in order, that drops it.
 */
export const judgeSnapshot = (snapshot: Snapshot, filters: SnapshotFilters, window: CaptureWindow): Result.Result<Snapshot, FilterRule> => {
  return Option.match(
    Array.findFirst(RULES, (rule) => {
      return !rule.passes({
        filters,
        snapshot,
        window,
      });
    }),
    {
      onNone: () => {
        return Result.succeed(snapshot);
      },
      onSome: (rule) => {
        return Result.fail(rule.name);
      },
    },
  );
};

/**
 * How far down the ranking a snapshot sits: the edited ones come after the rest.
 */
const BY_EDITING = Order.mapInput(Order.Boolean, (snapshot: Snapshot) => {
  return snapshot.authenticity.status === 'edited';
});

/**
 * Ranks the snapshots: the edited ones after the others, the provider's order otherwise.
 */
export const rankSnapshots = (snapshots: readonly Snapshot[]): readonly Snapshot[] => {
  return Array.sort(snapshots, BY_EDITING);
};
