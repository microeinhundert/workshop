import type { Effect, Option, Stream } from 'effect';

import type { InstallState } from '#src/features/install/model/install-state.ts';
import type { UpdateState } from '#src/features/install/model/update-state.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * A Version on this machine.
 */
export interface InstalledVersion {
  /**
   * The path of the program that starts it.
   */
  readonly executable: string;
  readonly version: VersionNumber;
}

/**
 * One start of an installed Version. Whoever starts it says how that goes, since only they know
 * when the product works. An end of the start of which nothing more was said than that it began
 * is one that came from outside: the person changed their mind, or the machine went down.
 */
export interface VersionTrial extends InstalledVersion {
  /**
   * Says that the program is about to begin: from here on, how the start ends says
   * something about the Version. A start that ends before this is no try of it.
   */
  readonly begun: Effect.Effect<void>;
  /**
   * Says that the program ended by itself with a fault, or cannot be
   * used. The Version is refused at once where it has never worked.
   */
  readonly failed: Effect.Effect<void>;
  /**
   * Says that the product works. It may be said again and again.
   */
  readonly working: Effect.Effect<void>;
}

/**
 * Starts what is installed.
 */
export interface VersionStarter {
  /**
   * Runs the start of the Version that is next, which lasts for as long as the product runs, and gives what came of it.
   * Where that Version is refused for a fault of its own, it goes back in the same run: the start is run again with the
   * Version to go back to, and what comes of that one is given.
   */
  readonly run: <Value, Failure, Requirements>(start: (trial: VersionTrial) => Effect.Effect<Value, Failure, Requirements>) => Effect.Effect<Value, Failure, Requirements>;
}

/**
 * Gets a product onto this machine and keeps it current, whichever product it is.
 */
export interface VersionInstall {
  /**
   * How far the product is from being on this machine, now and from now on. Once a Version is installed it says which
   * one starts next, and nothing an update does changes it before the newer Version is usable.
   */
  readonly changes: Stream.Stream<InstallState>;
  /**
   * Begins again after a failure. It does nothing while an attempt runs or once a Version is installed.
   */
  readonly retry: Effect.Effect<void>;
  /**
   * What starts the installed Version that is next, none while there is none. Asking for it changes nothing.
   */
  readonly starter: Effect.Effect<Option.Option<VersionStarter>>;
  /**
   * How far a newer Version is, now and from now on.
   */
  readonly updates: Stream.Stream<UpdateState>;
}
