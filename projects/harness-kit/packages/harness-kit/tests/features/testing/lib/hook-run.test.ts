import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Duration, Effect, Function, Layer, Path } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { checkoutAt, inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { hookInputOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runHook } from '#src/features/testing/lib/hook-run.ts';
import { callFailureFields, ExternalRefused } from '#src/shared/model/protocol-failures.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';

/**
 * A Policy that adds context to every prompt.
 */
const PROMPT_CONTEXT: Policy = {
  events: ['UserPromptSubmit'],
  failMode: 'open',
  id: PolicyIdSchema.make('prompt-context'),
  run: Function.constant(
    Effect.succeed(
      DecisionSchema.cases.Context.make({
        text: 'Mind the release freeze.',
      }),
    ),
  ),
  timeout: Duration.seconds(1),
};

/**
 * A Policy that dies, and fails closed.
 */
const BROKEN: Policy = {
  events: ['Stop'],
  failMode: 'closed',
  id: PolicyIdSchema.make('broken'),
  run: Function.constant(Effect.die(new Error('a bug'))),
  timeout: Duration.seconds(1),
};

/**
 * A Policy that dies, and fails open.
 */
const FAILS_OPEN: Policy = {
  events: ['PreToolUse'],
  failMode: 'open',
  id: PolicyIdSchema.make('fails-open'),
  run: Function.constant(Effect.die(new Error('a bug'))),
  timeout: Duration.seconds(1),
};

/**
 * A Policy whose tracker call is refused, and fails open.
 */
const TRACKER_REFUSED: Policy = {
  events: ['PreToolUse'],
  failMode: 'open',
  id: PolicyIdSchema.make('issue-status'),
  run: Function.constant(
    Effect.failSync(() => {
      return ExternalRefused.make({
        ...callFailureFields('jira', 'issue_get', 'the token has expired'),
        kind: 'auth',
      });
    }),
  ),
  timeout: Duration.seconds(1),
};

/**
 * The working copy every edit of these tests lies in.
 */
const REPOSITORY = '/work/repository';

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt(REPOSITORY, 'feature/login')])), {
  buildPerTest: true,
})('runHook', (it) => {
  it.effect('runs a configuration end to end: its file loaded as the hook loads it, answered with exit code and output', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const config = path.join(root, 'harness.config.ts');
      const push = yield* runHook(config, preToolUse('git push origin main'));
      const status = yield* runHook(config, preToolUse('git status'));

      assert.deepStrictEqual(push, {
        exitCode: 2,
        stderr: 'Pushing is not allowed here.\nFix: Open a pull request instead.',
        stdout: '',
      });
      assert.deepStrictEqual(status, {
        exitCode: 0,
        stderr: '',
        stdout: '',
      });
    });
  });

  it.effect('runs the kit’s own Policies with a configuration, on the session state it is given', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const edit = postToolUseEdit(`${REPOSITORY}/src/main.ts`);
      yield* runHook(path.join(root, 'harness.config.ts'), edit);

      const touches = yield* sessionTouches(edit);
      assert.deepStrictEqual(touches, [
        {
          branch: 'feature/login',
          root: REPOSITORY,
        },
      ]);
    });
  });

  it.effect('runs given Policies, printing what Claude Code reads on standard output', () => {
    return Effect.gen(function* () {
      const answer = yield* runHook([PROMPT_CONTEXT], hookInputOf('UserPromptSubmit'));

      assert.strictEqual(answer.exitCode, 0);
      assert.include(answer.stdout, '"additionalContext":"Mind the release freeze."');
    });
  });

  it.effect('answers a Policy that dies by its fail mode, as the hook does', () => {
    return Effect.gen(function* () {
      const answer = yield* runHook([BROKEN], hookInputOf('Stop'));

      assert.strictEqual(answer.exitCode, 0);
      assert.include(answer.stdout, 'Policy broken could not decide (Error: a bug) and fails closed.');
    });
  });

  it.effect('lets a tool call through when the configuration is missing, and names the error at the session start', () => {
    return Effect.gen(function* () {
      const answer = yield* runHook('/nowhere/harness.config.ts', preToolUse('rm -rf build'));
      const start = yield* runHook('/nowhere/harness.config.ts', hookInputOf('SessionStart'));

      assert.deepStrictEqual([answer.exitCode, answer.stderr], [0, '']);
      assert.include(start.stdout, 'does not exist');
    });
  });

  it.effect('names the Policy that failed open and its failure, with its fields such as kind, on the policy_failed_open line', () => {
    return Effect.gen(function* () {
      const answer = yield* runHook([TRACKER_REFUSED], preToolUse('git status'));

      assert.strictEqual(answer.exitCode, 0);
      assert.notInclude(answer.stderr, '[object Object]');
      assert.match(answer.stderr, /policy_failed_open \{"policy":"issue-status","problem":"ExternalRefused: jira issue_get: the token has expired \(kind=auth\)"\}$/u);
    });
  });

  it.effect('logs as the bin does under HARNESS_KIT_DEBUG=1: debug lines in the debug log, never on standard error', () => {
    return Effect.gen(function* () {
      const call = preToolUse('git status');

      const answer = yield* runHook([FAILS_OPEN], call).pipe(
        withEnvironment({
          HARNESS_KIT_DEBUG: '1',
        }),
      );

      const sessionState = yield* SessionState;
      const debugLog = yield* sessionState.list(call, 'debug');
      assert.include(answer.stderr, 'policy_failed_open');
      assert.notInclude(answer.stderr, 'policy_decided');
      assert.include(String(debugLog), 'message=policy_decided');
    });
  });
});
