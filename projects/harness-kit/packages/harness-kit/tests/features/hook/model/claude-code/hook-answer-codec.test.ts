import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { encodeAnswer } from '#src/features/hook/model/claude-code/hook-answer-codec.ts';
import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';

/**
 * A case of one event.
 */
interface EventCase {
  readonly event: HookEvent;
}

/**
 * A case of one event and what the hook prints for it.
 */
interface PrintedCase {
  readonly event: HookEvent;
  readonly printed: string;
}

/**
 * A case of one event, a Verdict, and the message of the refusal it answers.
 */
interface RefusedCase {
  readonly event: HookEvent;
  readonly message: string;
  readonly verdict: Verdict;
}

/**
 * The Verdict of Policies that all allowed.
 */
const EMPTY: Verdict = {
  context: Option.none(),
  denial: Option.none(),
  question: Option.none(),
  stopBlock: Option.none(),
};

/**
 * A Verdict with only a denial.
 */
const DENIED: Verdict = {
  ...EMPTY,
  denial: Option.some('Pushing to main is not allowed.\nFix: Push to a feature branch.'),
};

/**
 * A Verdict with only block-stop reasons.
 */
const BLOCKED: Verdict = {
  ...EMPTY,
  stopBlock: Option.some('The work is not saved.\nFix: Commit it.'),
};

/**
 * A Verdict with only a question.
 */
const ASKED: Verdict = {
  ...EMPTY,
  question: Option.some('This deletes a database.'),
};

/**
 * A Verdict with only context.
 */
const INFORMED: Verdict = {
  ...EMPTY,
  context: Option.some('The rules are current.'),
};

describe('Hook answer codec', () => {
  it.effect.each<EventCase>([
    {
      event: 'SessionStart',
    },
    {
      event: 'UserPromptSubmit',
    },
    {
      event: 'PreToolUse',
    },
    {
      event: 'PostToolUse',
    },
    {
      event: 'PostToolUseFailure',
    },
    {
      event: 'Stop',
    },
    {
      event: 'SubagentStop',
    },
  ])('prints nothing for $event when every Policy allows', ({ event }) => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer(event, EMPTY);

      assert.deepStrictEqual(printed, Option.none());
    });
  });

  it.effect.each<RefusedCase>([
    {
      event: 'PreToolUse',
      message: 'Pushing to main is not allowed.\nFix: Push to a feature branch.',
      verdict: DENIED,
    },
    {
      event: 'UserPromptSubmit',
      message: 'Pushing to main is not allowed.\nFix: Push to a feature branch.',
      verdict: DENIED,
    },
    {
      event: 'PreToolUse',
      message: 'The work is not saved.\nFix: Commit it.',
      verdict: BLOCKED,
    },
    {
      event: 'UserPromptSubmit',
      message: 'This deletes a database.',
      verdict: ASKED,
    },
  ])('refuses a $event call on standard error with exit 2: $message', ({ event, message, verdict }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(encodeAnswer(event, verdict));

      assert.deepStrictEqual([failure._tag, failure.message], ['HookRefused', message]);
    });
  });

  it.effect('lets the user confirm a PreToolUse call and tells the agent the question, before the context', () => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer('PreToolUse', {
        ...ASKED,
        context: Option.some('The database is local.'),
      });

      assert.deepStrictEqual(
        printed,
        Option.some(
          String.raw`{"hookSpecificOutput":{"additionalContext":"harness-kit asked the user to confirm this tool call, with this reason:\nThis deletes a database.\nIf the user declined it, rewrite the call so that the reason no longer holds, or ask the user what they want instead.\n\nThe database is local.","hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"This deletes a database."}}`,
        ),
      );
    });
  });

  it.effect('tells the agent the question of a PreToolUse call without context', () => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer('PreToolUse', ASKED);

      assert.deepStrictEqual(
        printed,
        Option.some(
          String.raw`{"hookSpecificOutput":{"additionalContext":"harness-kit asked the user to confirm this tool call, with this reason:\nThis deletes a database.\nIf the user declined it, rewrite the call so that the reason no longer holds, or ask the user what they want instead.","hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"This deletes a database."}}`,
        ),
      );
    });
  });

  it.effect.each<PrintedCase>([
    {
      event: 'PreToolUse',
      printed: '{"hookSpecificOutput":{"additionalContext":"The rules are current.","hookEventName":"PreToolUse"}}',
    },
    {
      event: 'PostToolUse',
      printed: '{"hookSpecificOutput":{"additionalContext":"The rules are current.","hookEventName":"PostToolUse"}}',
    },
    {
      event: 'PostToolUseFailure',
      printed: '{"hookSpecificOutput":{"additionalContext":"The rules are current.","hookEventName":"PostToolUseFailure"}}',
    },
    {
      event: 'UserPromptSubmit',
      printed: '{"hookSpecificOutput":{"additionalContext":"The rules are current.","hookEventName":"UserPromptSubmit"}}',
    },
    {
      event: 'SessionStart',
      printed: 'The rules are current.',
    },
  ])('hands context to the agent on a $event call', ({ event, printed }) => {
    return Effect.gen(function* () {
      const answer = yield* encodeAnswer(event, INFORMED);

      assert.deepStrictEqual(answer, Option.some(printed));
    });
  });

  it.effect.each<EventCase>([
    {
      event: 'Stop',
    },
    {
      event: 'SubagentStop',
    },
  ])('blocks a $event with the joined reasons on standard output and exit 0', ({ event }) => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer(event, BLOCKED);

      assert.deepStrictEqual(printed, Option.some(String.raw`{"decision":"block","reason":"The work is not saved.\nFix: Commit it."}`));
    });
  });

  it.effect.each<PrintedCase>([
    {
      event: 'PostToolUse',
      printed: String.raw`{"decision":"block","hookSpecificOutput":{"additionalContext":"The rules are current.","hookEventName":"PostToolUse"},"reason":"Pushing to main is not allowed.\nFix: Push to a feature branch."}`,
    },
    {
      event: 'PostToolUseFailure',
      printed: String.raw`{"decision":"block","hookSpecificOutput":{"additionalContext":"The rules are current.","hookEventName":"PostToolUseFailure"},"reason":"Pushing to main is not allowed.\nFix: Push to a feature branch."}`,
    },
  ])('blocks on a $event call, after the tool ran, with the denial as the reason and the context beside it', ({ event, printed }) => {
    return Effect.gen(function* () {
      const answer = yield* encodeAnswer(event, {
        ...DENIED,
        context: Option.some('The rules are current.'),
      });

      assert.deepStrictEqual(answer, Option.some(printed));
    });
  });

  it.effect('prints every objection at session start as a notice, since session start never blocks', () => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer('SessionStart', {
        ...DENIED,
        context: Option.some('The rules are current.'),
      });

      assert.deepStrictEqual(printed, Option.some('Pushing to main is not allowed.\nFix: Push to a feature branch.\n\nThe rules are current.'));
    });
  });

  it.effect('shows context at a stop to the user as a system message, since the agent takes none there', () => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer('Stop', INFORMED);

      assert.deepStrictEqual(printed, Option.some('{"systemMessage":"The rules are current."}'));
    });
  });

  it.effect('a stop block keeps its context beside it as a system message', () => {
    return Effect.gen(function* () {
      const printed = yield* encodeAnswer('SubagentStop', {
        ...BLOCKED,
        context: Option.some('The rules are current.'),
      });

      assert.deepStrictEqual(printed, Option.some(String.raw`{"decision":"block","reason":"The work is not saved.\nFix: Commit it.","systemMessage":"The rules are current."}`));
    });
  });
});
