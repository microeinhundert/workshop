import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Layer } from 'effect';

import { SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { currentSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';

describe('currentSnapshot', () => {
  it.effect('holds the installation, the choices, the voice and the Stage as they are now, without the cause of a failure', () => {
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
      assert.propertyVal(snapshot, 'isOpeningPlayed', true);
      assert.propertyVal(snapshot, 'voice', 'ready');
    });
  });
});
