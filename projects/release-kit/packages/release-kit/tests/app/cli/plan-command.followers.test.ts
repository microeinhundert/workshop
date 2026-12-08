import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path, Record, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { BASE_COMMIT, CHANGE_COMMIT, checkedFiles, GADGETS_PROJECT, pullRequest, WIDGETS_PROJECT } from '#tests/helpers/checked-repository.ts';
import { JOB_ENV, runPlan } from '#tests/helpers/plan-command-run.ts';

/**
 * The gadgets Project, whose `@acme/gadgets` follows `@acme/widgets`, which feeds it.
 */
const GADGETS_FOLLOWING: ReleaseConfigInput = {
  ...GADGETS_PROJECT,
  targets: [
    {
      follows: ['@acme/widgets'],
      ignore: ['tests/**'],
      kind: 'npm',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * A pull request on the repository of two Projects where gadgets follows widgets: gadgets released at
 * {@link BASE_COMMIT}, then widgets' source changed with no changeset, the world's tags as given besides gadgets'.
 */
const followerChanged = Effect.fnUntraced(function* (tags: { readonly [tag: string]: string }) {
  const base = yield* checkedFiles({}, WIDGETS_PROJECT, GADGETS_FOLLOWING);

  const pull = yield* pullRequest(base, {
    'packages/widgets/src/index.ts': 'export const widget = 2;\n',
  });

  yield* Ref.update(pull.world.state, (state) => {
    return Struct.assign(state, {
      tags: Record.set(tags, '@acme/gadgets@2.0.0', BASE_COMMIT),
    });
  });

  return pull;
});

/**
 * The notices of gadgets' plan over the pull request.
 */
const gadgetsNotices = Effect.fnUntraced(function* (tags: { readonly [tag: string]: string }) {
  const path = yield* Path.Path;
  const pull = yield* followerChanged(tags);
  const run = yield* runPlan(path.join(pull.root, 'packages/gadgets/release.config.ts'), JOB_ENV, pull);

  assert.strictEqual(run.exit._tag, 'Success');

  return run.report.notices;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit plan of a follower', (it) => {
  it.effect('writes no notice for changes of a followed target released since the follower’s last tag, which its follow-on covers', () => {
    return Effect.gen(function* () {
      const notices = yield* gadgetsNotices({
        '@acme/widgets@1.0.0': CHANGE_COMMIT,
      });

      assert.deepStrictEqual(notices, []);
    });
  });

  it.effect('notices changes of a followed target not released since the follower’s last tag', () => {
    return Effect.gen(function* () {
      const notices = yield* gadgetsNotices({});

      assert.deepStrictEqual(notices, [
        '`@acme/gadgets` of the Project `gadgets` changed since @acme/gadgets@2.0.0 with no pending changeset covering it (packages/widgets/src/index.ts): add a changeset naming it, or an empty one if the change should release nothing',
      ]);
    });
  });
});
