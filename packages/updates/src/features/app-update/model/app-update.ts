import type { Effect, Stream } from 'effect';

import type { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';

/**
 * What became of the move of an app to a folder where it can be replaced.
 *
 * - `failed`: the app stays where it is. `onFailed` was told why, unless no folder takes the app any more, which the
 *   state says. Nothing else has changed either, but where the log says `moved_copy_left`.
 * - `moved`: a copy of the app lies there. This one was asked to quit, for which it has half a minute, and the copy
 *   opens by itself then.
 * - `taken`: something lies there under the name of the app, which was left as it is.
 */
export type MoveOutcome = 'failed' | 'moved' | 'taken';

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
   * app that was not in time, which is asked to quit, since the old one is put back. An app that has nothing to confirm
   * goes on, so that each may say so at every opening, and as often as it likes.
   */
  readonly confirm: Effect.Effect<boolean>;
  /**
   * Has the Version that is ready take the place of the app, and whether it does: the app is then asked to quit, for
   * which it has half a minute, and the newer one opens by itself. False is where none is ready any more, or something
   * is in the way.
   */
  readonly handOver: Effect.Effect<boolean>;
  /**
   * Whether `move` has opened the app, which lies where it has moved to since. It is so for this one opening, in which
   * to tell the person that they may delete the app they had opened before.
   */
  readonly hasMoved: boolean;
  /**
   * Moves the app to where it can be replaced, which its state names, and what became of that. The app that runs stays
   * where it is, since macOS does not say where one lies that it opened from a place of its own.
   */
  readonly move: Effect.Effect<MoveOutcome>;
}
