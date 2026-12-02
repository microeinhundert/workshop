import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, Predicate, String } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { planCommand } from '#src/app/cli/plan-command.ts';
import { Claude } from '#src/features/claude/api/claude.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { claudeAnswering, documentationPullRequest, pullRequestsOf } from '#tests/helpers/pull-request-stubs.ts';

/**
 * The `plan` command line, run on the given arguments.
 */
const plan = Command.runWith(planCommand, {
  version: '0.0.0',
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Plan command', (it) => {
  it.effect("prints Claude's plan for a pull request", () => {
    return Effect.gen(function* () {
      yield* plan(['--pr', '7']).pipe(
        Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))),
        Effect.provideService(
          Claude,
          claudeAnswering({
            nothingToTest: 'Only the README changes.',
          }),
        ),
      );

      const lines = yield* TestConsole.logLines;

      assert.isTrue(
        Array.some(lines, (line) => {
          return Predicate.isString(line) && pipe(line, String.includes('Only the README changes.'));
        }),
      );
    });
  });
});
