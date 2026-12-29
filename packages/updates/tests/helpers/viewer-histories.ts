import { Array, Effect, Option, Struct } from 'effect';

import { VersionNumber } from '#src/features/version-list/model/version.ts';
import { offer, offeredUpdate, opened, type TestApp } from '#tests/helpers/install-runs.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { updateNow, updatesToReady } from '#tests/helpers/update-states.ts';
import { type Manner, nextVersion, startViewer } from '#tests/helpers/viewer-starts.ts';

/**
 * The number of the newer viewer of {@link readyToUpdate}.
 */
export const NEWER = VersionNumber.make('1.1.0');

/**
 * Offers a viewer of a number at the source of an app, in the place of what it offered before.
 */
export const offerNumber = Effect.fnUntraced(function* (app: TestApp, version: string) {
  const viewer = yield* packagedViewer({
    version,
  });

  yield* offer(app, viewer);
});

/**
 * Opens an app until it has got the viewer its source offers ready, and starts nothing.
 */
export const openedToReady = (app: TestApp) => {
  return opened(app, updatesToReady);
};

/**
 * Opens an app and starts its viewer once, where a start of the {@link NEWER} one goes as said and any other works.
 */
export const openedToStart = (app: TestApp, manner: Manner) => {
  return opened(
    app,
    Effect.fnUntraced(function* (install) {
      yield* statesToEnd(install);

      const started = yield* startViewer(install, {
        [NEWER]: manner,
      });

      const next = yield* nextVersion(install);

      return {
        next: Option.map(next, Struct.get('version')),
        started,
        update: yield* updateNow(install),
      };
    }),
  );
};

/**
 * What an app shows once it is opened: which viewer starts next, and what there is to say of an update.
 */
export const openedToLook = (app: TestApp) => {
  return opened(
    app,
    Effect.fnUntraced(function* (install) {
      const states = yield* statesToEnd(install);

      return {
        shown: Array.last(states),
        update: yield* updateNow(install),
      };
    }),
  );
};

/**
 * An app with a viewer that was installed before there was a history, and the {@link NEWER} one that is installed too.
 * It is closed, and nothing was ever started.
 */
export const readyToUpdate = Effect.gen(function* () {
  const update = yield* offeredUpdate;

  yield* openedToReady(update.app);

  return update;
});
