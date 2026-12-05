import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { Config, Console, Effect, FileSystem } from 'effect';

import { decodeReleasePlan, hasPendingRelease } from './release-plan.ts';

/**
 * Prints `true` when the release plan file named by `RELEASE_PLAN`, written by `changeset status --output`, holds a
 * release, and `false` otherwise, for the release workflow's plan to read; the plan, not the files in `.changeset/`,
 * says what is pending, since Changesets never consumes a changeset that names only a workspace it does not version.
 */
const pendingRelease = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const planFile = yield* Config.String('RELEASE_PLAN');
  const text = yield* fileSystem.readFileString(planFile);
  const plan = yield* decodeReleasePlan(text);

  yield* Console.log(hasPendingRelease(plan));
});

NodeRuntime.runMain(Effect.provide(pendingRelease, NodeServices.layer));
