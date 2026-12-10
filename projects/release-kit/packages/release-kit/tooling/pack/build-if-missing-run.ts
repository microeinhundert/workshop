import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { withLayerFailureReport } from '@microeinhundert/kit-foundation';
import { Console, Effect, Path } from 'effect';

import { withBuildFailureReport } from '#tooling/pack/build-failures.ts';
import { buildIfMissing } from '#tooling/pack/build-if-missing.ts';

/**
 * What the package's `prelint` and `pretypecheck` steps wait for: the declarations of the bundle, which the packages
 * that import release-kit type-check against.
 */
const OUTPUT = 'dist/release-kit.d.mts';

/**
 * The package's `prelint` and `pretypecheck` step: builds release-kit (`npm run build`) when its `dist/` is missing,
 * from any package of the workspace, and writes one line when it did; a failed build writes its message and the
 * output of the build, and nothing else.
 */
const run = Effect.gen(function* () {
  const path = yield* Path.Path;
  const built = yield* buildIfMissing(path.join(import.meta.dirname, '..', '..'), OUTPUT);

  if (built) {
    yield* Console.log('release-kit: dist/ was missing and is built (`npm run build` shows the build output)');
  }
});

run.pipe(
  withBuildFailureReport,
  Effect.provide(withLayerFailureReport(NodeServices.layer)),
  NodeRuntime.runMain({
    disableErrorReporting: true,
  }),
);
