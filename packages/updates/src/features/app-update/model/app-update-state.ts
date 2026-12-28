import { Schema } from 'effect';

import { UpdateState } from '#src/features/install/model/update-state.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * Why a newer Version cannot take the place of the app that runs, where it runs now.
 *
 * - `other-volume`: the app is on another volume than the folder its Versions are kept in, so no one step puts a newer
 *   one in its place.
 * - `read-only`: the app is on a volume that takes no changes, such as a disk image.
 * - `translocated`: the app was opened from a place where no person keeps it. macOS does so with a downloaded app
 *   nobody has moved yet, from a random place of its own, and does not say where the app really is. The folder the
 *   update keeps its Versions in is such a place too.
 * - `unwritable`: the account may not change the app or the folder it is in.
 */
export const PlaceFault = Schema.Literals(['other-volume', 'read-only', 'translocated', 'unwritable']);

/**
 * Why a newer Version cannot take the place of the app that runs.
 */
export type PlaceFault = typeof PlaceFault.Type;

/**
 * A folder a Mac keeps apps in, where one can be replaced: `shared` is the one of the Mac, which only an administrator
 * may change, and `home` the one in the home folder of the person.
 */
export const ApplicationsPlace = Schema.Literals(['home', 'shared']);

/**
 * A folder a Mac keeps apps in, where one can be replaced.
 */
export type ApplicationsPlace = typeof ApplicationsPlace.Type;

/**
 * What would have an app replaceable that is not where it is: a copy of it in a folder of apps.
 */
const AppMove = Schema.Struct({
  /**
   * Whether the app moves now, since the person asked for it. It stays so until the app has quit.
   */
  isUnderWay: Schema.Boolean,
  to: ApplicationsPlace,
});

/**
 * Why a newer Version of the app was set aside: it `failed` where the app belongs, or was `unmoved`, since the system
 * did not let it be put there.
 */
export const SetAsideReason = Schema.Literals(['failed', 'unmoved']);

/**
 * Why a newer Version of the app was set aside.
 */
export type SetAsideReason = typeof SetAsideReason.Type;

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
    /**
     * What `move` would do about it, none where nothing the app can do would help: it lies in a folder of apps already,
     * neither of them takes it, or the app names none.
     */
    move: Schema.OptionFromOptionalKey(AppMove),
  }),
  Off,
  /**
   * The newer Version is unpacked beside the app and was checked. It is not in the place of the app yet.
   */
  Ready,
  /**
   * The newer Version did not take the place of the app for good, so the one before it is in use and that Version is
   * never tried again. It is told for as long as the app that found itself back is open, and until a newer Version
   * arrives.
   */
  Schema.TaggedStruct('SetAside', {
    inUse: VersionNumber,
    reason: SetAsideReason,
    version: VersionNumber,
  }),
  Unpacking,
  WaitingForRoom,
]).pipe(Schema.toTaggedUnion('_tag'));

/**
 * How far a newer Version of the app that runs is from taking its place.
 */
export type AppUpdateState = typeof AppUpdateState.Type;
