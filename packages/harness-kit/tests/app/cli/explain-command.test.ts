import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { hookPayloadOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { configProject, inProject } from '#tests/helpers/config-files.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration with two Policies on Bash before a tool call, one that denies `git push` and one that adds context,
 * and one on every stop.
 */
const EXPLAINED_CONFIG = `import { DecisionSchema, defineConfig, type HookInput } from '@studio/harness-kit';
import { Duration, Effect, Option } from '@studio/harness-kit/effect';

const pushes = (input: HookInput): boolean => {
  return input.event === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.startsWith('git push'));
};

export default defineConfig({
  policies: [
    {
      events: ['PreToolUse'],
      failMode: 'closed',
      id: 'no-push',
      run: (input: HookInput) => {
        if (pushes(input)) {
          return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Open a pull request instead.', reason: 'Pushing is not allowed here.' }));
        }

        return Effect.succeed(DecisionSchema.cases.Allow.make({}));
      },
      timeout: Duration.seconds(1),
      tools: ['Bash'],
    },
    {
      events: ['PreToolUse'],
      failMode: 'open',
      id: 'release-notes',
      run: () => Effect.succeed(DecisionSchema.cases.Context.make({ text: 'Mind the release freeze.' })),
      timeout: Duration.seconds(1),
    },
    {
      events: ['Stop'],
      failMode: 'open',
      id: 'stop-check',
      run: () => Effect.succeed(DecisionSchema.cases.Allow.make({})),
      timeout: Duration.seconds(1),
    },
  ],
});
`;

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Explain command', (it) => {
  it.effect('prints each Policy that runs with its decision and timing, the Policies that do not run, and the merged answer', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(preToolUse('git push origin main'))).pipe(inProject(root));

      const printed = yield* TestConsole.logLines;
      assert.deepStrictEqual(printed, [
        'PreToolUse of Bash in session session-1',
        '- no-push denies (0 ms): Pushing is not allowed here.\nFix: Open a pull request instead.',
        '- release-notes adds context (0 ms): Mind the release freeze.',
        'Not run: stop-check, touches',
        'The hook exits with 2 and writes to standard error:\nPushing is not allowed here.\nFix: Open a pull request instead.',
      ]);
    });
  });

  it.effect('prints what the hook writes to standard output when it lets the call through', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(preToolUse('git status'))).pipe(inProject(root));

      const lines = yield* TestConsole.logLines;
      assert.include(lines, '- no-push allows (0 ms)');
      assert.include(String(lines), 'The hook exits with 0 and writes to standard output:\n{"hookSpecificOutput"');
    });
  });

  it.effect('has no side effects: an edit it explains records no Touch', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* writeFiles(root, {
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const edit = {
        ...postToolUseEdit(`${root}/harness.config.ts`),
        cwd: root,
      };

      yield* runHarnessKit(['explain'], hookPayloadOf(edit)).pipe(inProject(root));

      const touches = yield* sessionTouches(edit).pipe(inProject(root));
      const printed = yield* TestConsole.logLines;
      assert.include(String(printed), '- touches allows');
      assert.deepStrictEqual(touches, []);
    });
  });

  it.effect('refuses a payload it cannot read, naming the problem', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* runHarnessKit(['explain'], Effect.succeed('not json')).pipe(inProject(root), Effect.flip);

      const errors = yield* TestConsole.errorLines;
      assert.include(String(errors), 'not JSON with a known hook_event_name');
    });
  });
});
