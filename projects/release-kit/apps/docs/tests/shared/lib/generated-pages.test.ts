import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { printedReference, releaseKitFolder } from '#src/shared/lib/generated-pages.ts';

/**
 * How long a case may run: starting Node on release-kit's sources takes a second, far below it.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

layer(NodeServices.layer)('printedReference', (it) => {
  it.effect(
    "fails with the cause a failing printer of release-kit wrote, so the build's error says why",
    () => {
      return Effect.gen(function* () {
        const folder = yield* releaseKitFolder;
        // release-kit's own test of its printer runs this program, which fails with the message asserted here.
        const failure = yield* Effect.flip(printedReference(folder, ['tests/helpers/json-printer-run.ts', 'failure']));

        assert.strictEqual(failure._tag, 'ReleaseKitReferenceUnreadable');
        assert.include(failure.message, 'exit code 1');
        assert.include(failure.message, 'the value could not be read');
      });
    },
    CASE_TIMEOUT,
  );
});
