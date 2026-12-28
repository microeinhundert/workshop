import type { Stream } from 'effect';

import type { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';

/**
 * How an app of macOS follows the update of itself.
 */
export interface AppUpdate {
  /**
   * How far a newer Version of the app is, now and from now on.
   */
  readonly changes: Stream.Stream<AppUpdateState>;
}
