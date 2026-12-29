import { Array, Effect, Function, Match, Option, Schema } from 'effect';

import { type HookEvent, HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { paragraphs, type Verdict } from '#src/features/hook/model/verdict.ts';
import { HookRefused } from '#src/shared/model/hook-failures.ts';

/**
 * The permission decision that lets the user confirm a tool call.
 */
const AskSchema = Schema.Literal('ask');

/**
 * The decision that keeps the agent working, after a tool call or instead of stopping.
 */
const BlockSchema = Schema.Literal('block');

/**
 * The event-specific part of a JSON answer: context for the agent, and for `PreToolUse` a question to the user.
 */
const HookSpecificOutputSchema = Schema.Struct({
  additionalContext: Schema.OptionFromOptionalKey(Schema.String),
  hookEventName: HookEventSchema,
  permissionDecision: Schema.OptionFromOptionalKey(AskSchema),
  permissionDecisionReason: Schema.OptionFromOptionalKey(Schema.String),
});

/**
 * The event-specific part of a JSON answer.
 */
type HookSpecificOutput = typeof HookSpecificOutputSchema.Type;

/**
 * A JSON answer on standard output, which Claude Code reads when the hook exits with 0.
 */
const HookOutputSchema = Schema.Struct({
  decision: Schema.OptionFromOptionalKey(BlockSchema),
  hookSpecificOutput: Schema.OptionFromOptionalKey(HookSpecificOutputSchema),
  reason: Schema.OptionFromOptionalKey(Schema.String),
  /**
   * A message Claude Code shows the user, not the agent.
   */
  systemMessage: Schema.OptionFromOptionalKey(Schema.String),
});

/**
 * Writes a JSON answer as text.
 */
const encodeHookOutput = Schema.encodeEffect(Schema.fromJsonString(HookOutputSchema));

/**
 * What the hook prints on standard output, if anything. A refusal is the failure `HookRefused` instead: the hook exits
 * with 2 and its message is printed on standard error, where Claude Code reads it.
 */
type Answer = Effect.Effect<Option.Option<string>, HookRefused>;

/**
 * How one event answers a Verdict.
 */
type EventAnswer = (event: HookEvent, verdict: Verdict) => Answer;

/**
 * Prints the JSON answer that keeps the agent working with the given reason, or with the given event-specific part.
 */
const printed = (reason: Option.Option<string>, specific: Option.Option<HookSpecificOutput>): Answer => {
  return encodeHookOutput({
    decision: Option.as(reason, BlockSchema.literal),
    hookSpecificOutput: specific,
    reason,
    systemMessage: Option.none(),
  }).pipe(Effect.orDie, Effect.asSome);
};

/**
 * Refuses with the given message.
 */
const refused = (message: string): Answer => {
  return Effect.fail(
    HookRefused.make({
      message,
    }),
  );
};

/**
 * The event-specific part that hands the given context to the agent, when there is one.
 */
const contextPart = (event: HookEvent, context: Option.Option<string>) => {
  return Option.map(context, (text) => {
    return HookSpecificOutputSchema.make({
      additionalContext: Option.some(text),
      hookEventName: event,
      permissionDecision: Option.none(),
      permissionDecisionReason: Option.none(),
    });
  });
};

/**
 * Prints the given context as the event's additional context, or nothing when there is none.
 */
const contextAnswer = (event: HookEvent, context: Option.Option<string>): Answer => {
  if (Option.isNone(context)) {
    return Effect.succeedNone;
  }

  return printed(Option.none(), contextPart(event, context));
};

/**
 * Whatever the Verdict objects with, the first of a denial, the joined block-stop reasons and the joined questions.
 */
const objection = (verdict: Verdict) => {
  return Option.firstSomeOf([verdict.denial, verdict.stopBlock, verdict.question]);
};

/**
 * `SessionStart` never blocks: every part of the Verdict is printed as plain text, which Claude Code adds to the
 * session's context.
 */
const answerSessionStart: EventAnswer = (_event, verdict) => {
  return Effect.succeed(paragraphs(Array.getSomes([verdict.denial, verdict.stopBlock, verdict.question, verdict.context])));
};

/**
 * `UserPromptSubmit` refuses the prompt on any objection, since Claude Code asks nothing there, and otherwise adds the
 * context; it prints nothing when the Verdict is empty, because that output would enter the context.
 */
const answerPromptSubmit: EventAnswer = (event, verdict) => {
  return Option.match(objection(verdict), {
    onNone: () => {
      return contextAnswer(event, verdict.context);
    },
    onSome: refused,
  });
};

/**
 * The question of a `PreToolUse` call as the agent reads it. Claude Code shows `permissionDecisionReason` to the user
 * alone, so without it the agent of a declined call learns only that it was declined, and cannot rewrite the call.
 */
const questionForAgent = (question: string) => {
  return `harness-kit asked the user to confirm this tool call, with this reason:\n${question}\nIf the user declined it, rewrite the call so that the reason no longer holds, or ask the user what they want instead.`;
};

/**
 * `PreToolUse` refuses the tool call on a denial or a block-stop reason, lets the user confirm it on a question (and
 * tells the agent the question, the context after it), and otherwise adds the context.
 */
const answerPreToolUse: EventAnswer = (event, verdict) => {
  const refusal = Option.firstSomeOf([verdict.denial, verdict.stopBlock]);

  if (Option.isSome(refusal)) {
    return refused(refusal.value);
  }

  if (Option.isNone(verdict.question)) {
    return contextAnswer(event, verdict.context);
  }

  return printed(
    Option.none(),
    Option.some(
      HookSpecificOutputSchema.make({
        additionalContext: paragraphs([questionForAgent(verdict.question.value), ...Option.toArray(verdict.context)]),
        hookEventName: event,
        permissionDecision: Option.some(AskSchema.literal),
        permissionDecisionReason: verdict.question,
      }),
    ),
  );
};

/**
 * `PostToolUse` and `PostToolUseFailure` cannot undo the call: an objection blocks with its reason, which Claude Code
 * hands the agent beside the tool's result or error, and the context goes beside it. Claude Code's hooks reference
 * lists only `additionalContext` in the section of `PostToolUseFailure` and `decision: "block"` in its table of every
 * event; Claude Code 2.1.358 was observed to hand the agent both.
 */
const answerPostToolUse: EventAnswer = (event, verdict) => {
  const reason = objection(verdict);

  if (Option.isNone(reason)) {
    return contextAnswer(event, verdict.context);
  }

  return printed(reason, contextPart(event, verdict.context));
};

/**
 * `Stop` and `SubagentStop` block on an objection, so the agent keeps working on its reason; Claude Code hands the
 * agent no context there, so a context is shown to the user as a system message (a stop check that gave up says so
 * there).
 */
const answerStop: EventAnswer = (_event, verdict) => {
  const reason = objection(verdict);

  if (Option.isNone(reason) && Option.isNone(verdict.context)) {
    return Effect.succeedNone;
  }

  return encodeHookOutput({
    decision: Option.as(reason, BlockSchema.literal),
    hookSpecificOutput: Option.none(),
    reason,
    systemMessage: verdict.context,
  }).pipe(Effect.orDie, Effect.asSome);
};

/**
 * How each event answers.
 */
const eventAnswer = Match.type<HookEvent>().pipe(
  Match.when('SessionStart', Function.constant(answerSessionStart)),
  Match.when('UserPromptSubmit', Function.constant(answerPromptSubmit)),
  Match.when('PreToolUse', Function.constant(answerPreToolUse)),
  Match.whenOr('PostToolUse', 'PostToolUseFailure', Function.constant(answerPostToolUse)),
  Match.whenOr('Stop', 'SubagentStop', Function.constant(answerStop)),
  Match.exhaustive,
);

/**
 * Answers Claude Code with the Verdict for a call of the given event: succeeds with what to print on standard output
 * (exit 0), or fails with `HookRefused` (exit 2, its message on standard error). An empty Verdict prints nothing.
 */
export const encodeAnswer = (event: HookEvent, verdict: Verdict): Answer => {
  return eventAnswer(event)(event, verdict);
};
