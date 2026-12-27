import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { currentSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';

layer(launcherServices)('launcherServices', (it) => {
  it.effect('say that there is nowhere to download the Stage from', () => {
    return Effect.gen(function* () {
      const snapshot = yield* currentSnapshot;

      assert.nestedPropertyVal(snapshot, 'install.failure._tag', 'SourceUnknown');
      assert.nestedPropertyVal(snapshot, 'run._tag', 'Stopped');
    });
  });
});
