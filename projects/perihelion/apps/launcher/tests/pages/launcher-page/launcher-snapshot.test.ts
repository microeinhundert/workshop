import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { InstallState, SourceUnreachable, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Effect, Layer } from 'effect';

import { currentSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';

describe('currentSnapshot', () => {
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

      const snapshot = yield* currentSnapshot.pipe(provideBuilt(Layer.merge(stillStageLayer(installed, downloading), stillReportsLayer)));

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

      const snapshot = yield* currentSnapshot.pipe(provideBuilt(Layer.merge(stillStageLayer(failed), stillReportsLayer)));

      assert.nestedPropertyVal(snapshot, 'install.failure._tag', 'SourceUnreachable');
      assert.notNestedProperty(snapshot, 'install.failure.cause');
      assert.nestedPropertyVal(snapshot, 'run._tag', 'Stopped');
      assert.propertyVal(snapshot, 'reports', 'unasked');
    });
  });
});
