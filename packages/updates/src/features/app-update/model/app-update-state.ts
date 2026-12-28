import { Schema } from 'effect';

import { UpdateState } from '#src/features/install/model/update-state.ts';

/**
 * Why a newer Version cannot take the place of the app that runs, where it runs now.
 *
 * - `other-volume`: the app is on another volume than the folder its Versions are kept in, so no one step puts a newer
 *   one in its place.
 * - `read-only`: the app is on a volume that takes no changes, such as a disk image.
 * - `translocated`: macOS opened the app from a random place of its own, as it does with a downloaded app nobody has
 *   moved yet. Where the app really is, it does not say.
 * - `unwritable`: the account may not change the app or the folder it is in.
 */
export const PlaceFault = Schema.Literals(['other-volume', 'read-only', 'translocated', 'unwritable']);

/**
 * Why a newer Version cannot take the place of the app that runs.
 */
export type PlaceFault = typeof PlaceFault.Type;

/**
 * The states an update of the app has as one of a product it installs does.
 */
const { Checking, Downloading, Idle, Off, Ready, Unpacking, WaitingForRoom } = UpdateState.cases;

/**
 * How far a newer Version of the app that runs is from taking its place. As with an {@link UpdateState} it has no
 * failure: what fails is tried again later, and the app that runs stays as it is.
 */
export const AppUpdateState = Schema.Union([
  Checking,
  Downloading,
  Idle,
  /**
   * The app cannot be replaced where it is, so nothing is looked for.
   */
  Schema.TaggedStruct('NotPossible', {
    fault: PlaceFault,
  }),
  Off,
  /**
   * The newer Version is unpacked beside the app and was checked. It is not in the place of the app yet.
   */
  Ready,
  Unpacking,
  WaitingForRoom,
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * How far a newer Version of the app that runs is from taking its place.
 */
export type AppUpdateState = typeof AppUpdateState.Type;
