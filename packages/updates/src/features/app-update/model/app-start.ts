import { Data, type Option } from 'effect';

import type { SetAsideReason } from '#src/features/app-update/model/app-update-state.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * A newer Version that did not work or could not be put in place, and the one that is in use instead.
 */
export interface SetAsideVersion {
  readonly inUse: VersionNumber;
  readonly reason: SetAsideReason;
  readonly version: VersionNumber;
}

/**
 * What the start of an app begins with, for its update to go on from.
 */
export interface AppOpening {
  /**
   * What kept the start from looking after the update, none where nothing did. The app opens all the same.
   */
  readonly failure: Option.Option<InstallFailure>;
  /**
   * Whether this is a newer Version in the place of the old one that has yet to say that it works, with
   * `AppUpdate.confirm`. The old one is put back where it does not in time.
   */
  readonly hasToConfirm: boolean;
  /**
   * The newer Version that did not work or could not be put in place, where this is the first start since. No other
   * start says so again.
   */
  readonly setAside: Option.Option<SetAsideVersion>;
}

/**
 * What an app is to do as it starts, before it opens a window: open, or quit since another one takes its place, which
 * then opens by itself.
 */
export type AppStart = Data.TaggedEnum<{
  readonly Leave: { readonly [Key in never]: never };
  readonly Open: AppOpening;
}>;

/**
 * What an app is to do as it starts.
 */
export const AppStart = Data.taggedEnum<AppStart>();
