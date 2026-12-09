import { ConfigProvider, Effect, Ref, Struct } from 'effect';

import { releasePullRequestStage } from '#src/features/release-pull-request/lib/release-pull-request-stage.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';
import { type FakeWorld, makeWorld, runExit } from '#tests/helpers/fake-world.ts';
import { JOB_ENV } from '#tests/helpers/release-scenario.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * A changeset that bumps `@acme/widgets` as given.
 */
export const widgetsChangeset = (id: string, type: 'major' | 'minor' | 'patch', summary: string): PendingChangeset => {
  return {
    id,
    releases: [
      {
        name: '@acme/widgets',
        type,
      },
    ],
    summary,
  };
};

/**
 * A world whose default branch has `@acme/widgets` 1.2.0 in `packages/widgets` and the given changesets pending.
 */
export const pendingWorld = (changesets: readonly PendingChangeset[]) => {
  return makeWorld((empty) => {
    return Struct.assign(empty, {
      changesets,
      workspaces: {
        '@acme/widgets': {
          folder: 'packages/widgets',
          version: '1.2.0',
        },
      },
    });
  });
};

/**
 * Adds a changeset to the default branch, as a merged pull request would.
 */
export const mergeChangeset = (world: FakeWorld, changeset: PendingChangeset) => {
  return Ref.update(world.state, (state) => {
    return Struct.assign(state, {
      changesets: [...state.changesets, changeset],
    });
  });
};

/**
 * Restores the checkout (its pending changesets and workspaces' versions) as it was before a run: a job's checkout is
 * thrown away with the job, and only what it pushed stays.
 */
const discardCheckout = (world: FakeWorld) => {
  return Effect.map(Ref.get(world.state), (before) => {
    return Ref.update(world.state, (state) => {
      return Struct.assign(state, {
        changesets: before.changesets,
        workspaces: before.workspaces,
      });
    });
  });
};

/**
 * One run of the `release-pr` job against the world, as GitHub Actions runs it in a job of `acme/widgets` on a push to
 * the default branch: its exit, interrupted where the world cut it off. The job's checkout is discarded after it.
 */
export const releasePrRun = Effect.fn('releasePrRun')(function* (world: FakeWorld, configFile: string, run: string) {
  const restore = yield* discardCheckout(world);

  return yield* releasePullRequestStage(configFile).pipe(inWorld(world, run), Effect.provideService(ConfigProvider.ConfigProvider, JOB_ENV), runExit(world), Effect.ensuring(restore));
});
