import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { recordTouch } from '#src/features/session/lib/touches.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { blockText, subagentStopIn } from '#tests/helpers/stop-answers.ts';
import { callsIn, checkAnswer, checkAnswerTo, DATED_TRANSCRIPT, optionsFor, toolsWith } from '#tests/helpers/stop-command-world.ts';

/**
 * The options of a command that also holds subagents of the type `builder`.
 */
const holdingBuilders = (tools: string) => {
  return {
    ...optionsFor(tools),
    subagentTypes: ['builder'],
  };
};

/**
 * A clone where a subagent of the session wrote a file the command covers, and the tools of a check whose every run
 * exits with 1.
 */
const cloneOfSubagent = Effect.fnUntraced(function* () {
  const { root } = yield* clonedRepository();
  const tools = yield* toolsWith('1\n1\n1', DATED_TRANSCRIPT);

  yield* writeFiles(root, {
    'apps/web/form.ts': 'export {};',
  });
  yield* recordTouch(subagentStopIn(root, tools, 'builder'), root);

  return {
    root,
    tools,
  };
});

layer(SESSION_STATE_LAYER)('stop-command at the end of a subagent', (it) => {
  it.effect('a subagent of a named type is held with the output of the command, whose log is its own beside the one of the main agent', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* cloneOfSubagent();
      const held = yield* checkAnswerTo(root, subagentStopIn(root, tools, 'builder'), holdingBuilders(tools));
      const main = yield* checkAnswer(root, tools, holdingBuilders(tools));

      assert.include(blockText(held), 'lint run 1 mode=\n');
      assert.include(blockText(held), 'give your whole report again');
      assert.include(blockText(held), '/stop-output/lint.agent-1.log');
      assert.include(blockText(main), 'lint run 2 mode=\n');
      assert.include(blockText(main), '/stop-output/lint.log');
    }).pipe(withEnvironment({}));
  });

  it.effect('a subagent of another type is let go without a run, and so is every subagent where the option is not set', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* cloneOfSubagent();

      const other = yield* checkAnswerTo(root, subagentStopIn(root, tools, 'Explore'), holdingBuilders(tools));
      const unset = yield* checkAnswerTo(root, subagentStopIn(root, tools, 'builder'), optionsFor(tools));
      const calls = yield* callsIn(tools);

      assert.deepStrictEqual([other._tag, unset._tag, calls], ['Allow', 'Allow', []]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a subagent that worked in a worktree of its own is judged by the changes there', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      const tools = yield* toolsWith('1', DATED_TRANSCRIPT);
      const beside = yield* temporaryDirectory();
      const worktree = `${beside}/worktree`;
      yield* git(root, ['worktree', 'add', '--quiet', '-b', 'subagent', worktree]);

      yield* writeFiles(worktree, {
        'apps/web/form.ts': 'export {};',
      });

      const end = subagentStopIn(worktree, tools, 'builder');
      yield* recordTouch(end, worktree);

      const decision = yield* checkAnswerTo(root, end, holdingBuilders(tools));

      assert.strictEqual(decision._tag, 'BlockStop');
    }).pipe(withEnvironment({}));
  });
});
