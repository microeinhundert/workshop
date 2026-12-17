import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { type HookInput, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { handledDecisions, type UnresolvedEntry, unresolvedEntry, unresolvedLoosenings, type UnresolvedMode } from '#src/features/hook/model/unresolved-commands.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';
import { postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * A guard's question about a construct it could not resolve.
 */
const UNRESOLVED = DecisionSchema.cases.Ask.make({
  reason: 'harness-kit cannot tell what this command writes.',
  unresolved: {
    guarded: 'the protected files',
    items: ['$(cat target.txt)'],
  },
});

/**
 * A question of a Policy that resolved the call.
 */
const PUSH_QUESTION = DecisionSchema.cases.Ask.make({
  reason: 'This command pushes to a protected branch.',
});

/**
 * A guard's refusal of a resolved write into what it guards.
 */
const GUARDED_WRITE = DecisionSchema.cases.Deny.make({
  fix: 'Ask a person to change it.',
  reason: 'harness.config.ts is protected.',
});

/**
 * The time a stand-in entry is written at.
 */
const TIME = '2026-12-17T10:00:00.000Z';

/**
 * What the named Policies decided, in their order.
 */
const outcomes = (decisions: readonly (readonly [string, Decision])[]) => {
  return Array.map(decisions, ([policy, decision]) => {
    return {
      decision,
      policy: PolicyIdSchema.make(policy),
    };
  });
};

/**
 * The log entry for a Bash call under the given mode, with the Verdict the dispatcher answers.
 */
const entryFor = (mode: UnresolvedMode, decided: readonly (readonly [string, Decision])[], input: HookInput = preToolUse('cat target.txt > "$(cat target.txt)"')) => {
  const all = outcomes(decided);

  const verdict = mergeDecisions(
    handledDecisions(
      mode,
      Array.map(all, ({ decision }) => {
        return decision;
      }),
    ),
  );

  return unresolvedEntry({
    input,
    mode,
    outcomes: all,
    time: TIME,
    verdict,
  });
};

describe('Unresolved commands', () => {
  describe('handledDecisions', () => {
    it('keeps every Decision as it is under ask', () => {
      const decisions = [UNRESOLVED, PUSH_QUESTION, GUARDED_WRITE];

      assert.deepStrictEqual(handledDecisions('ask', decisions), decisions);
    });

    it('turns only the unresolved questions into consent under allow, in their order', () => {
      assert.deepStrictEqual(handledDecisions('allow', [UNRESOLVED, PUSH_QUESTION, GUARDED_WRITE, ALLOW]), [ALLOW, PUSH_QUESTION, GUARDED_WRITE, ALLOW]);
    });
  });

  describe('unresolvedLoosenings', () => {
    it('finds nothing when the local configuration keeps or tightens the mode and the log', () => {
      assert.deepStrictEqual(
        unresolvedLoosenings(
          {
            log: Option.none(),
            mode: Option.some('allow'),
          },
          {
            log: Option.some('/repository/.harness/unresolved.jsonl'),
            mode: Option.some('ask'),
          },
        ),
        [],
      );
    });

    it('refuses allow over a central mode left unset, which counts as ask', () => {
      assert.deepStrictEqual(
        unresolvedLoosenings(
          {
            log: Option.none(),
            mode: Option.none(),
          },
          {
            log: Option.none(),
            mode: Option.some('allow'),
          },
        ),
        ['lets the commands the guards cannot resolve through without asking (`unresolvedCommands.mode: allow`)'],
      );
    });

    it('refuses a log moved to another file', () => {
      assert.deepStrictEqual(
        unresolvedLoosenings(
          {
            log: Option.some('/central/unresolved.jsonl'),
            mode: Option.none(),
          },
          {
            log: Option.some('/repository/unresolved.jsonl'),
            mode: Option.none(),
          },
        ),
        ['moves the log of unresolved commands from /central/unresolved.jsonl to /repository/unresolved.jsonl'],
      );
    });

    it('keeps the same log written again', () => {
      assert.deepStrictEqual(
        unresolvedLoosenings(
          {
            log: Option.some('/central/unresolved.jsonl'),
            mode: Option.some('allow'),
          },
          {
            log: Option.some('/central/unresolved.jsonl'),
            mode: Option.some('allow'),
          },
        ),
        [],
      );
    });
  });

  describe('unresolvedEntry', () => {
    it('logs an unresolved question that was asked, with the guards that asked', () => {
      assert.deepStrictEqual(
        entryFor('ask', [
          ['self-protection', UNRESOLVED],
          ['branch-guard', ALLOW],
        ]),
        Option.some({
          command: 'cat target.txt > "$(cat target.txt)"',
          cwd: '/work/repository',
          mode: 'ask',
          outcome: 'asked',
          policies: ['self-protection'],
          reason:
            'harness-kit cannot tell what this command writes or runs: $(cat target.txt). It lets a Bash call through on its own only when every write resolves to a literal path outside the protected files and the command runs no data as code, so it asks you: allow it only if none of this touches the protected files.',
          sessionId: SessionIdSchema.make('session-1'),
          time: TIME,
          unresolved: ['$(cat target.txt)'],
        }),
      );
    });

    it('logs an unresolved question that allow dropped, with the question it would have asked', () => {
      const entry = entryFor('allow', [['self-protection', UNRESOLVED]]);

      assert.deepStrictEqual(
        Option.map(entry, ({ mode, outcome, reason }) => {
          return {
            mode,
            outcome,
            reason,
          };
        }),
        Option.some<Pick<UnresolvedEntry, 'mode' | 'outcome' | 'reason'>>({
          mode: 'allow',
          outcome: 'allowed',
          reason:
            'harness-kit cannot tell what this command writes or runs: $(cat target.txt). It lets a Bash call through on its own only when every write resolves to a literal path outside the protected files and the command runs no data as code, so it asks you: allow it only if none of this touches the protected files.',
        }),
      );
    });

    it('logs an allowed call as asked when another Policy still asks', () => {
      const entry = entryFor('allow', [
        ['self-protection', UNRESOLVED],
        ['push-guard', PUSH_QUESTION],
      ]);

      assert.deepStrictEqual(
        Option.map(entry, ({ outcome, policies, reason }) => {
          return {
            outcome,
            policies,
            reason,
          };
        }),
        Option.some<Pick<UnresolvedEntry, 'outcome' | 'policies' | 'reason'>>({
          outcome: 'asked',
          policies: ['self-protection'],
          reason: 'This command pushes to a protected branch.',
        }),
      );
    });

    it('logs a refusal under either mode, naming the Policy that refused', () => {
      const entry = entryFor('allow', [
        ['self-protection', GUARDED_WRITE],
        ['path-guard', UNRESOLVED],
      ]);

      assert.deepStrictEqual(
        Option.map(entry, ({ outcome, policies, reason, unresolved }) => {
          return {
            outcome,
            policies,
            reason,
            unresolved,
          };
        }),
        Option.some<Pick<UnresolvedEntry, 'outcome' | 'policies' | 'reason' | 'unresolved'>>({
          outcome: 'denied',
          policies: ['self-protection', 'path-guard'],
          reason: 'harness.config.ts is protected.\nFix: Ask a person to change it.',
          unresolved: ['$(cat target.txt)'],
        }),
      );
    });

    it('names the subagent that made the call', () => {
      const input = {
        ...preToolUse('rm -rf "$out"'),
        agentType: Option.some('worker'),
      };

      assert.deepStrictEqual(
        Option.map(entryFor('ask', [['self-protection', UNRESOLVED]], input), ({ agentType }) => {
          return agentType;
        }),
        Option.some('worker'),
      );
    });

    it('logs nothing for a call no Policy questioned or refused', () => {
      assert.deepStrictEqual(
        entryFor('ask', [
          ['self-protection', ALLOW],
          ['push-guard', PUSH_QUESTION],
        ]),
        Option.none(),
      );
    });

    it('logs nothing for a call that is not Bash', () => {
      assert.deepStrictEqual(entryFor('ask', [['self-protection', GUARDED_WRITE]], postToolUseEdit('harness.config.ts')), Option.none());
    });
  });
});
