import type { Effect, Stream } from 'effect';

import type { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';

/**
 * How an app of macOS follows the update of itself.
 */
export interface AppUpdate {
  /**
   * How far a newer Version of the app is, now and from now on.
   */
  readonly changes: Stream.Stream<AppUpdateState>;
  /**
   * Says that this app works, once what a person sees of it has answered, and whether it goes on: false is for a newer
   * app that was not in time, which has to quit, since the old one is put back. An app that has nothing to confirm goes
   * on, so that each may say so at every opening, and as often as it likes.
   */
  readonly confirm: Effect.Effect<boolean>;
  /**
   * Has the Version that is ready take the place of the app, and whether it does: the app then has to quit, for which
   * it has half a minute, and the newer one opens by itself. False is where none is ready any more, or something is in
   * the way.
   */
  readonly handOver: Effect.Effect<boolean>;
}
