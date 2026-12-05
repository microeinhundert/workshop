import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { DateTime, Duration, Effect, Layer, Option } from 'effect';

import { specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import { FIXED_CASE } from '#src/features/authoring/model/fixed-case.ts';
import { BrowsersFolder } from '#src/features/browser/api/browsers-folder.ts';
import { runCases } from '#src/features/run/lib/plan-run.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { standInServerLayer } from '#src/features/stand-in/lib/stand-in-server.ts';
import { PASSED, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';

/**
 * The stand-in a case runs against, and the platform.
 */
const runLayer = standInServerLayer.pipe(Layer.provideMerge(NodeServices.layer));

layer(runLayer)('Plan run', (it) => {
  it.effect('leaves a case out as not tested when the deadline has passed before it starts', () => {
    return Effect.gen(function* () {
      const workspace = yield* specWorkspace;
      const now = yield* DateTime.now;

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      const outcome = yield* runCases([FIXED_CASE], {
        authorFor: () => {
          return Effect.die('a case past the deadline was authored');
        },
        deadline: DateTime.subtractDuration(now, Duration.minutes(1)),
        port: Option.none(),
        results: workspace.folder,
        workspace,
      }).pipe(
        Effect.provideService(SiteSpecs, siteSpecs),
        Effect.provideService(
          BrowsersFolder,
          BrowsersFolder.of({
            path: workspace.folder,
          }),
        ),
      );

      assert.deepStrictEqual(outcome, {
        cases: [],
        notTested: [
          {
            reason: "The run's time limit was reached before this case finished.",
            userStory: FIXED_CASE.userStory,
          },
        ],
      });
    });
  });
});
