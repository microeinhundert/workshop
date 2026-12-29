import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { RECORDED } from '#tests/helpers/recorded-pull-request.ts';
import { mergeOf } from '#tests/helpers/repository-merges.ts';
import { IN_MAIN, isRefusedFor, strays, straysWith } from '#tests/helpers/repository-policies.ts';
import { PULL_REQUESTS } from '#tests/helpers/repository-pull-requests.ts';

/**
 * How long a case may run: one bundled hook run, on a loaded machine,
 * which for a `gh` that never answers lasts as long as the Policy may.
 */
const CASE_TIMEOUT = 60_000;

/**
 * What the `merge-target` Policy refuses a merge with where it could not read the pull request itself.
 */
const targetUnread = (number: number) => {
  return `GitHub did not say which branch pull request #${number} merges into.`;
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's merge-target Policy, for what GitHub and its command line answer", (it) => {
  it.effect(
    "reads GitHub's own answers through its filters, down to the old path of a renamed file",
    () => {
      return Effect.gen(function* () {
        const reason = `Pull request #${RECORDED.number} merges into main and is not low-risk: it changes a guarded file, docs/agents/tools.md.`;
        const passed = yield* strays(IN_MAIN, [mergeOf(RECORDED.number, RECORDED.commit)], isRefusedFor(reason));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'refuses a merge where gh cannot be started',
    () => {
      return Effect.gen(function* () {
        const passed = yield* straysWith('missing')(IN_MAIN, [mergeOf(PULL_REQUESTS.lowRisk)], isRefusedFor(targetUnread(PULL_REQUESTS.lowRisk)));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'refuses a merge where gh does not answer for as long as the Policy may run',
    () => {
      return Effect.gen(function* () {
        const passed = yield* straysWith('hanging')(IN_MAIN, [mergeOf(PULL_REQUESTS.lowRisk)], isRefusedFor('Policy merge-target could not decide (it did not decide within 10s) and fails closed.'));

        assert.deepStrictEqual(passed, []);
      });
    },
    CASE_TIMEOUT,
  );
});
