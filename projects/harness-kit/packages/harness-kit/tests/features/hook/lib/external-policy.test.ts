import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Function, Option, String } from 'effect';

import { externalPolicy } from '#src/features/hook/lib/external-policy.ts';
import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type FailMode, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import { fixtureExecutable, fixtureJsonRecord, fixtureRecord, RECORD_CALL } from '#tests/helpers/fixture-executables.ts';

/**
 * The call every case decides.
 */
const CALL = preToolUse('git push --force');

/**
 * The deny the stand-in external Policy answers.
 */
const DENY = DecisionSchema.cases.Deny.make({
  fix: 'Push without --force.',
  reason: 'Force pushes rewrite shared history.',
});

/**
 * A script that prints the file `response.json` of its folder and exits with the given code.
 */
const respond = (exitCode: number) => {
  return `cat > /dev/null; cat "$(dirname "$0")/response.json"; exit ${exitCode}`;
};

/**
 * The files of an executable that answers {@link DENY}, written as an external Policy in another language prints it.
 */
const DENYING: FileTree = {
  'response.json': '{"protocol":1,"output":{"decision":{"_tag":"Deny","reason":"Force pushes rewrite shared history.","fix":"Push without --force."}}}',
};

/**
 * A `PreToolUse` Policy of Bash run by the given executable, with the given fail mode.
 */
const policyOf = (external: ExternalExecutable, failMode: FailMode) => {
  return externalPolicy({
    events: ['PreToolUse'],
    external,
    failMode,
    id: PolicyIdSchema.make('force-push'),
    tools: ['Bash'],
  });
};

/**
 * The Verdict of a `PreToolUse` call of Bash with an external Policy of the given fail mode, whose executable runs the
 * given script beside the given files, with the given timeout.
 */
const verdictOf = Effect.fnUntraced(function* (failMode: FailMode, fixture: readonly [script: string, files: FileTree], timeout: Duration.Duration = Duration.seconds(5)) {
  const external = yield* fixtureExecutable(fixture[0], fixture[1], timeout);

  return yield* dispatchHook([policyOf(external, failMode)], CALL);
});

// A live clock, since the timeout case runs a real process whose deadline never comes on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('External Policy', (it) => {
  it.effect('returns the Decision its executable prints, as an in-process Policy does', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(respond(0), DENYING);

      const decision = yield* policyOf(external, 'closed').run(CALL);

      assert.deepStrictEqual(decision, DENY);
    });
  });

  it.effect('merges into the same Verdict as an in-process Policy with the same Decision', () => {
    return Effect.gen(function* () {
      const external = yield* verdictOf('closed', [respond(0), DENYING]);

      const inProcess = yield* dispatchHook(
        [
          {
            events: ['PreToolUse'],
            failMode: 'closed',
            id: PolicyIdSchema.make('force-push'),
            run: Function.constant(Effect.succeed(DENY)),
            timeout: Duration.seconds(5),
          },
        ],
        CALL,
      );

      assert.deepStrictEqual(external, inProcess);
    });
  });

  it.effect('runs its executable as `decide` with the hook call on standard input, in Claude Code’s names', () => {
    return Effect.gen(function* () {
      const external = yield* fixtureExecutable(`${RECORD_CALL}; cat "$(dirname "$0")/response.json"`, {
        'response.json': '{"protocol":1,"output":{"decision":{"_tag":"Allow"}}}',
      });

      yield* policyOf(external, 'closed').run(CALL);

      const argv = yield* fixtureRecord(external, 'argv');
      const stdin = yield* fixtureJsonRecord(external, 'stdin');

      assert.deepStrictEqual(
        [argv, stdin],
        [
          'decide\n',
          {
            input: {
              cwd: '/work/repository',
              hook_event_name: 'PreToolUse',
              session_id: 'session-1',
              tool_input: {
                command: 'git push --force',
              },
              tool_name: 'Bash',
              transcript_path: '/work/transcript.jsonl',
            },
            protocol: 1,
          },
        ],
      );
    });
  });

  it.effect.each([
    {
      case: 'a local setup failure',
      files: {},
      script: `cat > /dev/null; echo 'policy runtime missing' >&2; exit 2`,
    },
    {
      case: 'a deny without its fix',
      files: {
        'response.json': '{"protocol":1,"output":{"decision":{"_tag":"Deny","reason":"No."}}}',
      },
      script: respond(0),
    },
    {
      case: 'a remote refusal',
      files: {
        'response.json': {
          error: {
            kind: 'network',
            message: 'Forge unreachable.',
          },
          protocol: 1,
        },
      },
      script: respond(1),
    },
  ])('denies by its closed fail mode on $case', ({ files, script }) => {
    return Effect.gen(function* () {
      const verdict = yield* verdictOf('closed', [script, files]);

      assert.isTrue(Option.exists(verdict.denial, String.startsWith('Policy force-push could not decide')));
    });
  });

  it.effect('denies by its closed fail mode, naming the call that ran out of time, when it does not answer within its timeout', () => {
    return Effect.gen(function* () {
      const verdict = yield* verdictOf('closed', ['exec sleep 10', {}], Duration.millis(300));

      assert.isTrue(Option.exists(verdict.denial, String.includes('could not decide (ExternalTimedOut: ')));
      assert.isTrue(Option.exists(verdict.denial, String.includes(' decide: no answer within 300ms)')));
    });
  });

  it.effect('allows by its open fail mode, logging the call that ran out of time, when it does not answer within its timeout', () => {
    return Effect.gen(function* () {
      const { lines, value: verdict } = yield* capturedLogs(verdictOf('open', ['exec sleep 10', {}], Duration.millis(300)));

      assert.isTrue(Option.isNone(verdict.denial));

      const warnings = Array.filter(lines, String.includes(' level=WARN '));
      const warning = Array.head(warnings);

      assert.lengthOf(warnings, 1);
      assert.isTrue(Option.exists(warning, String.includes(' message=policy_failed_open policy=force-push ')));
      assert.isTrue(Option.exists(warning, String.includes(' decide: no answer within 300ms"')));
    });
  });
});
