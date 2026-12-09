import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Effect, Ref, Struct } from 'effect';

import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { tagStep } from '#src/features/steps/lib/tag-step.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { staleOnce } from '#tests/helpers/stale-reads.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The staging of `@acme/widgets` 1.3.0 from {@link RELEASED_COMMIT}, tagged `widgets@1.3.0`.
 */
const RELEASE: PlannedRelease = {
  commit: RELEASED_COMMIT,
  distTag: 'latest',
  kind: 'npm',
  lane: 'prod',
  prerelease: false,
  steps: ['Build', 'Publish', 'Tag', 'GitHubRelease'],
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * Runs the `Tag` step in a world where another run made the tag on the given commit right after this run's probe.
 */
const tagAfterRace = Effect.fn('tagAfterRace')(function* (commit: string) {
  const world = yield* makeWorld((empty) => {
    return Struct.assign(empty, {
      tags: {
        'widgets@1.3.0': commit,
      },
    });
  });

  const tag = yield* staleOnce(fakeGitHub(world).tag);

  const result = yield* tagStep(RELEASE).pipe(
    inWorld(world, 'run-1', {
      github: {
        tag,
      },
    }),
    Effect.mapError(Struct.get('message')),
    Effect.result,
  );

  const state = yield* Ref.get(world.state);

  return {
    result,
    tags: state.tags,
  };
});

layer(NodeServices.layer)('Tag step', (it) => {
  it.effect('counts a tag another run made on the same commit between probe and write as done', () => {
    return Effect.gen(function* () {
      const { result, tags } = yield* tagAfterRace(RELEASED_COMMIT);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
      });
    });
  });

  it.effect('fails a tag another run made on another commit between probe and write, naming both commits', () => {
    return Effect.gen(function* () {
      const { result } = yield* tagAfterRace('badc0de');

      assertFailure(result, `The tag widgets@1.3.0 points at commit badc0de, but this run releases commit ${RELEASED_COMMIT}.`);
    });
  });
});
