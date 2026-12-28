import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { InstallState, SourceUnreachable, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Effect, Layer } from 'effect';

import { currentSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { thisLauncherLayer } from '#tests/helpers/this-launcher.ts';

/**
 * What the page shows once the Stage is that far, in a Launcher whose build names no place to download from.
 */
const snapshotWhile = (install: InstallState, update?: UpdateState) => {
  return currentSnapshot.pipe(provideBuilt(Layer.mergeAll(stillStageLayer(install, update), stillReportsLayer, thisLauncherLayer)));
};

describe('currentSnapshot', () => {
  it.effect('holds the version of the Launcher, and whether it knows where to find a newer one', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotWhile(InstallState.cases.Checking.make({}));

      assert.deepStrictEqual(snapshot.launcher, {
        hasSource: false,
        version: '0.1.0',
      });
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

  it.effect('holds the installation, the choice of reports and the Stage as they are now, without the cause of a failure', () => {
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
    });
  });
});
