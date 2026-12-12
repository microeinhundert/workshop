import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { runKitBuild } from '#tooling/pack/run-build.ts';

layer(NodeServices.layer)('Running the build with its output collected', (it) => {
  it.effect('carries what a failed build wrote to standard output when it wrote nothing to standard error', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': '{}\n',
        'tooling/pack/build.ts': "console.log('pack found a cycle');\nprocess.exitCode = 1;\n",
      });

      const failure = yield* Effect.flip(runKitBuild(root, 'capture'));

      assert.strictEqual(failure._tag, 'PackFailed');
      assert.include(failure.message, 'pack found a cycle');
    });
  });
});
