import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { printedReference, workspaceChecksFolder } from '#src/shared/lib/generated-pages.ts';

/**
 * How long a case may run: starting Node on workspace-checks' sources takes a second, far below it.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

layer(NodeServices.layer)('printedReference', (it) => {
  it.effect(
    "fails with the cause a failing printer of workspace-checks wrote, so the build's error says why",
    () => {
      return Effect.gen(function* () {
        const folder = yield* workspaceChecksFolder;
        // A printer that fails as `printJson` does: its cause on standard error, then exit code 1.
        const failure = yield* Effect.flip(printedReference(folder, ['--eval', "process.stderr.write('the value could not be read'); process.exit(1);"]));

        assert.strictEqual(failure._tag, 'WorkspaceChecksReferenceUnreadable');
        assert.include(failure.message, 'exit code 1');
        assert.include(failure.message, 'the value could not be read');
      });
    },
    CASE_TIMEOUT,
  );
});
