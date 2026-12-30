import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { AppUpdateState, InstallState, SourceUnreachable, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Effect, Layer, Ref } from 'effect';

import { currentSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { recordedUpdateLayer, stillUpdateLayer, thisLauncherLayer } from '#tests/helpers/this-launcher.ts';

/**
 * What the page shows once the Stage and the Launcher are that far.
 */
const snapshotWhile = (install: InstallState, update?: UpdateState, launcherUpdate?: AppUpdateState) => {
  return currentSnapshot.pipe(provideBuilt(Layer.mergeAll(stillStageLayer(install, update), stillUpdateLayer(launcherUpdate), stillReportsLayer, thisLauncherLayer)));
};

/**
 * What the page shows in a Launcher that its move has opened, or that a person has.
 */
const snapshotOfMoved = Effect.fnUntraced(function* (hasMoved: boolean) {
  const calls = yield* Ref.make<readonly string[]>([]);

  const update = recordedUpdateLayer({
    calls,
    hasMoved,
  });

  return yield* currentSnapshot.pipe(provideBuilt(Layer.mergeAll(stillStageLayer(InstallState.cases.Checking.make({})), update, stillReportsLayer, thisLauncherLayer)));
});

describe('currentSnapshot', () => {
  it.effect('holds whether the Launcher has moved to where it lies', () => {
    return Effect.gen(function* () {
      const moved = yield* snapshotOfMoved(true);
      const opened = yield* snapshotOfMoved(false);

      assert.propertyVal(moved, 'hasMoved', true);
      assert.propertyVal(opened, 'hasMoved', false);
    });
  });

  it.effect('holds the version of the Launcher, and how far a newer one is', () => {
    return Effect.gen(function* () {
      const ready = AppUpdateState.cases.Ready.make({
        version: VersionNumber.make('0.2.0'),
      });

      const snapshot = yield* snapshotWhile(InstallState.cases.Checking.make({}), undefined, ready);

      assert.deepStrictEqual(snapshot.launcher, {
        version: '0.1.0',
      });
      assert.nestedPropertyVal(snapshot, 'launcherUpdate._tag', 'Ready');
      assert.nestedPropertyVal(snapshot, 'launcherUpdate.version', '0.2.0');
    });
  });

  it.effect('holds how far a newer Stage is beside the installed one', () => {
    return Effect.gen(function* () {
      const installed = InstallState.cases.Installed.make({
        version: VersionNumber.make('1.4.0'),
      });

      const downloading = UpdateState.cases.Downloading.make({
        received: 34,
        size: 100,
        version: VersionNumber.make('1.5.0'),
      });

      const snapshot = yield* snapshotWhile(installed, downloading);

      assert.nestedPropertyVal(snapshot, 'install.version', '1.4.0');
      assert.nestedPropertyVal(snapshot, 'update._tag', 'Downloading');
      assert.nestedPropertyVal(snapshot, 'update.received', 34);
      assert.nestedPropertyVal(snapshot, 'update.version', '1.5.0');
    });
  });

  it.effect('holds the installation, the choices, the voice and the Stage as they are now, without the cause of a failure', () => {
    return Effect.gen(function* () {
      const failed = InstallState.cases.Failed.make({
        failure: SourceUnreachable.make({
          cause: new Error('a wire broke'),
        }),
      });

      const snapshot = yield* snapshotWhile(failed);

      assert.nestedPropertyVal(snapshot, 'install.failure._tag', 'SourceUnreachable');
      assert.notNestedProperty(snapshot, 'install.failure.cause');
      assert.nestedPropertyVal(snapshot, 'run._tag', 'Stopped');
      assert.propertyVal(snapshot, 'reports', 'unasked');
      assert.propertyVal(snapshot, 'isOpeningPlayed', true);
      assert.propertyVal(snapshot, 'voice', 'ready');
    });
  });
});
