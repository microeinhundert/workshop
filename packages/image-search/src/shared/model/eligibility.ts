import { Array, Function, Match, Number, Option, Order, pipe, type Predicate, Result, Schema, String } from 'effect';

import type { AuthenticityStatus } from '#src/shared/model/authenticity.ts';
import type { CameraKind } from '#src/shared/model/camera.ts';
import { type CaptureWindow, requireCaptureInWindow } from '#src/shared/model/capture-window.ts';
import { isLicenceAllowed } from '#src/shared/model/licence.ts';
import { isLocationAllowed } from '#src/shared/model/location-filter.ts';
import type { SettingFilter, SettingMode, SettingStatus } from '#src/shared/model/setting.ts';
import type { AspectFilter, AuthenticityFilter, CameraFilter, OrientationFilter, SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import type { PixelSize, Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * The rules that drop a candidate, in the order they are judged, and `unreadable` last: a file the provider reported
 * that could not become a snapshot (no usable size, not an image, no allowed preview), which no filter judges.
 */
export const FilterRuleSchema = Schema.Literals(['capture-date', 'licence', 'resolution', 'orientation', 'aspect', 'camera', 'setting', 'authenticity', 'location', 'unreadable']);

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
const orientationHolds: (orientation: OrientationFilter) => Predicate.Predicate<PixelSize> = Match.type<OrientationFilter>().pipe(
  Match.when('any', Function.constant(Function.constTrue)),
  Match.when(
    'landscape',
    Function.constant((size: PixelSize) => {
      return !isSquare(size) && size.width > size.height;
    }),
  ),
  Match.when(
    'portrait',
    Function.constant((size: PixelSize) => {
      return !isSquare(size) && size.height > size.width;
    }),
  ),
  Match.when('square', Function.constant(isSquare)),
  Match.exhaustive,
);

/**
 * What each aspect holds the original to.
 */
const aspectHolds: (aspect: AspectFilter) => Predicate.Predicate<PixelSize> = Match.type<AspectFilter>().pipe(
  Match.when('1:1', Function.constant(isNearRatio(1))),
  Match.when('3:2', Function.constant(isNearRatio(3 / 2))),
  Match.when('4:3', Function.constant(isNearRatio(4 / 3))),
  Match.when('16:9', Function.constant(isNearRatio(16 / 9))),
  Match.when('any', Function.constant(Function.constTrue)),
  Match.exhaustive,
);

/**
 * The device kinds each camera filter accepts; an unknown kind fails a specific kind.
 */
const cameraKindsOf: (camera: CameraFilter) => readonly CameraKind[] = Match.type<CameraFilter>().pipe(
  Match.when('any', Function.constant<readonly CameraKind[]>(['camera', 'phone', 'unknown'])),
  Match.when('camera', Function.constant<readonly CameraKind[]>(['camera'])),
  Match.when('phone', Function.constant<readonly CameraKind[]>(['phone'])),
  Match.exhaustive,
);

/**
 * The statuses with no evidence that a setting filter keeps in the lenient mode, and drops in the strict one.
 */
const untoldStatusesOf: (mode: SettingMode) => readonly SettingStatus[] = Match.type<SettingMode>().pipe(
  Match.when('lenient', Function.constant<readonly SettingStatus[]>(['unknown'])),
  Match.when('strict', Function.constant<readonly SettingStatus[]>([])),
  Match.exhaustive,
);

/**
 * The statuses each setting filter accepts, given the statuses with no evidence its mode keeps: any status, or the
 * wanted one with those.
 */
const settingStatusesOf: (setting: SettingFilter) => (untold: readonly SettingStatus[]) => readonly SettingStatus[] = Match.type<SettingFilter>().pipe(
  Match.when(
    'any',
    Function.constant((): readonly SettingStatus[] => {
      return ['indoor', 'outdoor', 'unknown'];
    }),
  ),
  Match.when('indoor', () => {
    return (untold: readonly SettingStatus[]): readonly SettingStatus[] => {
      return ['indoor', ...untold];
    };
  }),
  Match.when('outdoor', () => {
    return (untold: readonly SettingStatus[]): readonly SettingStatus[] => {
      return ['outdoor', ...untold];
    };
  }),
  Match.exhaustive,
);

/**
 * Whether the evidence of the setting satisfies the filter.
 */
const hasSetting = ({ filters, snapshot }: Judgement) => {
  return Array.contains(settingStatusesOf(filters.setting)(untoldStatusesOf(filters.settingMode)), snapshot.setting.status);
};

/**
 * The statuses each authenticity filter accepts: never an AI-generated, stylized or heavily processed photograph, and
 * with the strict filter only the creator's own straight out of camera statement.
 */
const authenticityStatusesOf: (authenticity: AuthenticityFilter) => readonly AuthenticityStatus[] = Match.type<AuthenticityFilter>().pipe(
  Match.when('reviewable', Function.constant<readonly AuthenticityStatus[]>(['creator-declared-sooc', 'no-guarantee', 'edited', 'unknown'])),
  Match.when('sooc-declared', Function.constant<readonly AuthenticityStatus[]>(['creator-declared-sooc'])),
  Match.exhaustive,
);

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
      return orientationHolds(filters.orientation)(snapshot.original);
    },
  },
  {
    name: 'aspect',
    passes: ({ filters, snapshot }) => {
      return aspectHolds(filters.aspect)(snapshot.original);
    },
  },
  {
    name: 'camera',
    passes: (judgement) => {
      return Array.contains(cameraKindsOf(judgement.filters.camera), judgement.snapshot.camera.kind) && hasCameraModel(judgement);
    },
  },
  {
    name: 'setting',
    passes: hasSetting,
  },
  {
    name: 'authenticity',
    passes: ({ filters, snapshot }) => {
      return Array.contains(authenticityStatusesOf(filters.authenticity), snapshot.authenticity.status);
    },
  },
  {
    name: 'location',
    passes: ({ filters, snapshot }) => {
      return isLocationAllowed(filters, snapshot.location);
    },
  },
];

/**
 * Judges a snapshot against the filters and the capture window: the snapshot itself when every rule passes, or the
 * first rule, in order, that drops it.
 */
export const requireEligibleSnapshot = (snapshot: Snapshot, filters: SnapshotFilters, window: CaptureWindow): Result.Result<Snapshot, FilterRule> => {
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
