import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { AnswerRecord } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Layer, Path, pipe, Predicate, Ref, Schema, String } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { planCommand } from '#src/app/cli/plan-command.ts';
import { Claude, type ClaudeTask } from '#src/features/claude/api/claude.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { claudeAnswering, documentationPullRequest, pullRequestsOf } from '#tests/helpers/pull-request-stubs.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `plan` command line, run on the given arguments.
 */
const plan = Command.runWith(planCommand, {
  version: '0.0.0',
});

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(AnswerRecord.layer, NodeServices.layer), {
  buildPerTest: true,
})('Plan command', (it) => {
  it.effect("prints Claude's plan for a pull request", () => {
    return Effect.gen(function* () {
      yield* plan(['http://localhost:8787', '--pr', '7']).pipe(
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

  it.effect('tells Claude the tested URL and the context file, and lets it read the working directory', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const tasks = yield* Ref.make<readonly ClaudeTask<unknown>[]>([]);

      const folder = yield* temporaryDirectory({
        'context.md': 'The site is the fixture site of tests/fixtures.',
      });

      const claude = Claude.of({
        runTask: Effect.fnUntraced(function* <Answer>(task: ClaudeTask<Answer>) {
          yield* Ref.update(tasks, Array.append<ClaudeTask<unknown>>(task));

          return yield* Effect.orDie(
            Schema.decodeEffect(task.answer)({
              nothingToTest: 'Only the README changes.',
            }),
          );
        }),
      });

      yield* plan(['http://localhost:8787', '--pr', '7', '--context', path.join(folder, 'context.md')]).pipe(Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))), Effect.provideService(Claude, claude));

      const [task] = yield* Ref.get(tasks);

      assert.include(task?.prompt, 'The site is served at http://localhost:8787.');
      assert.include(task?.prompt, 'The site is the fixture site of tests/fixtures.');
      assert.strictEqual(task?.access.checkout, path.resolve('.'));
    });
  });

  it.effect('fails before asking Claude anything where the context file cannot be read', () => {
    return Effect.gen(function* () {
      const message = yield* toolFailureMessage(
        plan(['http://localhost:8787', '--pr', '7', '--context', '/no/such/context.md']).pipe(Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))), Effect.provideService(Claude, claudeAnswering({}))),
      );

      assert.include(message, 'Could not read the context file /no/such/context.md');
    });
  });
});
