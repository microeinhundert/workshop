import { Array, Option, type Predicate, Result } from 'effect';

import { isLicenceAllowed, type LicenceMode } from '#src/shared/model/licence.ts';
import type { SnapshotDetail } from '#src/shared/model/snapshot-detail.ts';
import { LicenceNotPermitted, LicenceUnknown, ProviderRestricted, type SnapshotRightsRefusal } from '#src/shared/model/snapshot-failures.ts';

/**
 * A photograph and the use its rights are judged against.
 */
interface Judgement {
  readonly detail: SnapshotDetail;
  readonly mode: LicenceMode;
}

/**
 * A reason to refuse and the test that triggers it.
 */
interface Rule {
  readonly isRefused: Predicate.Predicate<Judgement>;
  readonly refusal: (detail: SnapshotDetail) => SnapshotRightsRefusal;
}

/**
 * The rules, in the order they are judged: a licence that is unknown (none stated, two that disagree, or one the finder
 * cannot classify), one that does not permit the use the mode names, and any restriction the provider states on reuse.
 */
const RULES: readonly Rule[] = [
  {
    isRefused: ({ detail }) => {
      return detail.licence.kind === 'unknown';
    },
    refusal: () => {
      return LicenceUnknown.make();
    },
  },
  {
    isRefused: ({ detail, mode }) => {
      return !isLicenceAllowed(detail.licence.kind, mode);
    },
    refusal: () => {
      return LicenceNotPermitted.make();
    },
  },
  {
    isRefused: ({ detail }) => {
      return Array.isReadonlyArrayNonEmpty(detail.restrictions);
    },
    refusal: (detail) => {
      return ProviderRestricted.make({
        restrictions: detail.restrictions,
      });
    },
  },
];

/**
 * Re-checks a photograph's reuse rights before any file of it is fetched, failing closed: the first rule that refuses
 * names the reason, and the photograph is returned only when none does.
 */
export const requireDownloadRights = (detail: SnapshotDetail, mode: LicenceMode): Result.Result<SnapshotDetail, SnapshotRightsRefusal> => {
  return Option.match(
    Array.findFirst(RULES, (rule) => {
      return rule.isRefused({
        detail,
        mode,
      });
    }),
    {
      onNone: () => {
        return Result.succeed(detail);
      },
      onSome: (rule) => {
        return Result.fail(rule.refusal(detail));
      },
    },
  );
};
