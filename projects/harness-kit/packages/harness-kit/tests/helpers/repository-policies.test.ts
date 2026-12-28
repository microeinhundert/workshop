import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { CODEGRAPH_EXPLORE_TOOL } from '#src/features/codegraph/model/codegraph-refusals.ts';
import { bashCall, IN_WORKTREE, isRefusedFor, timedAnswer } from '#tests/helpers/repository-policies.ts';

// A live clock, since the hook runs in a process of its own.
layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's own Policies", (it) => {
  it.effect.each([
    {
      call: bashCall('git stash'),
      kind: 'a Bash call with its command',
      reason: 'Every worktree of the repository shares one stash',
    },
    {
      call: {
        input: {
          projectPath: 'OUTSIDE',
        },
        tool: CODEGRAPH_EXPLORE_TOOL,
      },
      kind: 'a call of another tool with its input',
      reason: 'codegraph_explore answers from the index of',
    },
    {
      call: {
        input: {
          projectPath: 'WORKTREE',
        },
        tool: CODEGRAPH_EXPLORE_TOOL,
      },
      kind: "a call of another tool whose input names the caller's folder",
      reason: 'to build its own CodeGraph index with',
    },
  ])('answer $kind, with the CPU time the answer took', ({ call, reason }) => {
    return Effect.gen(function* () {
      const { cpu, run } = yield* timedAnswer(IN_WORKTREE, call);

      assert.isTrue(isRefusedFor(reason)(run), `the hook exited ${run.exitCode}: ${run.stdout}${run.stderr}`);
      assert.isTrue(Duration.isPositive(cpu));
    });
  });
});
