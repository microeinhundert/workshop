import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { Array, Effect, Layer, Option } from 'effect';
import { Command } from 'effect/cli';

import { agentKitCommand } from '#src/app/cli/agent-kit-command.ts';
import { AnswerRecord } from '#src/shared/api/answer-record.ts';
import { GitHubWriter } from '#src/shared/api/github-writer.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GateRefused, GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * A pull request of `acme/widgets` that is open, not a draft, and ends in the commit `abc`.
 */
const OPEN_PULL = {
  changed_files: 1,
  draft: false,
  head: {
    sha: 'abc',
  },
  labels: [],
  state: 'open',
};

/**
 * A completed, successful check run of a name.
 */
const successOf = (name: string) => {
  return {
    conclusion: 'success',
    name,
    started_at: '2026-01-01T00:00:00Z',
    status: 'completed',
  };
};

/**
 * What GitHub answers for each path the commands read in these cases: pull request 7 changes a protected file and
 * carries the owner's label, its checks all succeeded; pull request 9 has no check run.
 */
const ANSWERS = LookupTable.make({
  'repos/acme/widgets': {
    owner: {
      login: 'owner',
    },
  },
  'repos/acme/widgets/commits/abc/check-runs?per_page=100&page=1': {
    check_runs: Array.map(['Tasks', 'Coverage', 'Workflows', 'Check', 'Owner approval'], successOf),
    total_count: 5,
  },
  'repos/acme/widgets/commits/def/check-runs?per_page=100&page=1': {
    check_runs: [],
    total_count: 0,
  },
  'repos/acme/widgets/issues/7/events?per_page=100&page=1': [
    {
      actor: {
        login: 'owner',
      },
      created_at: '2026-01-01T00:00:00Z',
      event: 'labeled',
      label: {
        name: 'owner-approved',
      },
      performed_via_github_app: null,
    },
  ],
  'repos/acme/widgets/pulls/7': {
    ...OPEN_PULL,
    labels: [{ name: 'owner-approved' }],
  },
  'repos/acme/widgets/pulls/7/files?per_page=100&page=1': [{ filename: 'harness.config.ts' }],
  'repos/acme/widgets/pulls/9': {
    ...OPEN_PULL,
    head: {
      sha: 'def',
    },
  },
  'repos/acme/widgets/pulls/10': {
    ...OPEN_PULL,
    changed_files: 3,
  },
  'repos/acme/widgets/pulls/10/files?per_page=100&page=1': [{ filename: 'README.md' }],
});

/**
 * The command line over the scripted answers.
 */
const agentKit = Command.runWith(agentKitCommand, {
  version: '0.0.0',
});

// A test console per case, so each reads only what its own run printed.
layer(
  Layer.mergeAll(
    NodeServices.layer,
    AnswerRecord.layer,
    GitHubWriter.layerFrom(() => {
      return GitHubFailed.make({
        message: 'these cases write nothing',
      });
    }),
    GitHub.layerFrom((path) => {
      return Option.match(ANSWERS.lookup(path), {
        onNone: () => {
          return GitHubFailed.make({
            message: `no answer for ${path}`,
          });
        },
        onSome: Effect.succeed,
      });
    }),
  ),
  {
    buildPerTest: true,
  },
)('agent-kit', (it) => {
  it.effect('owner-approval passes a protected change the owner labelled in the UI', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(agentKit(['owner-approval', '--pr', '7', '--repository', 'acme/widgets']));

      assert.deepStrictEqual(printed.logLines, ['owner-approval: passed']);
    });
  });

  it.effect('merge-gate passes an open pull request whose required checks succeeded', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(agentKit(['merge-gate', '--pr', '7', '--repository', 'acme/widgets']));

      assert.deepStrictEqual(printed.logLines, ['merge-gate: passed']);
    });
  });

  it.effect('merge-gate fails with GitHubFailed where GitHub has no answer for the pull request', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(agentKit(['merge-gate', '--pr', '8', '--repository', 'acme/widgets']));

      assert.instanceOf(failure, GitHubFailed);
    });
  });

  it.effect('merge-gate refuses with GateRefused after printing the report, where a check is missing', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(agentKit(['merge-gate', '--pr', '9', '--repository', 'acme/widgets']).pipe(Effect.flip));

      assert.instanceOf(printed.value, GateRefused);
      assert.include(printed.logLines[0], 'merge-gate: refused\n- Required check "Tasks" has not run on the head commit.');
    });
  });

  it.effect("owner-approval fails with GitHubFailed where the files listed are fewer than the pull request changed, as past GitHub's cap", () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(agentKit(['owner-approval', '--pr', '10', '--repository', 'acme/widgets']));

      assert.instanceOf(failure, GitHubFailed);
      assert.include(failure.message, 'fewer than the 3');
    });
  });
});
