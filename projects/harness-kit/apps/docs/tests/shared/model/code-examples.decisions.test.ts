import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type Decision, DecisionSchema, type HookEvent, HookEventSchema, type Policy, PolicyIdSchema } from '@microeinhundert/harness-kit';
import { checkoutAt, hookInputOf, type HookRun, inMemorySessionState, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Duration, Effect, FileSystem, Function, Layer, Match, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';

/**
 * The page whose table says what each Decision does on each event.
 */
const PAGE = `${GUIDES_FOLDER}/extending/how-a-hook-call-is-decided.mdx`;

/**
 * What every Decision of the test says.
 */
const SAID = 'The tests were not run.';

/**
 * The Decisions the table has a column for, in the order of its columns.
 */
const DECISIONS: readonly Decision[] = [
  DecisionSchema.cases.Deny.make({
    fix: 'Run npm test.',
    reason: SAID,
  }),
  DecisionSchema.cases.BlockStop.make({
    fix: 'Run npm test.',
    reason: SAID,
  }),
  DecisionSchema.cases.Ask.make({
    reason: SAID,
  }),
  DecisionSchema.cases.Context.make({
    text: SAID,
  }),
];

/**
 * The first row of the table.
 */
const HEADER = [
  'Event',
  ...Array.map(DECISIONS, (decision) => {
    return decision._tag;
  }),
];

/**
 * The parts of a hook's JSON answer that tell what Claude Code does with it.
 */
const HookAnswerSchema = Schema.Struct({
  decision: Schema.optionalKey(Schema.Literal('block')),
  hookSpecificOutput: Schema.optionalKey(
    Schema.Struct({
      permissionDecision: Schema.optionalKey(Schema.Literal('ask')),
    }),
  ),
  systemMessage: Schema.optionalKey(Schema.String),
});

/**
 * The parts of a hook's JSON answer that tell what Claude Code does with it.
 */
type HookAnswer = typeof HookAnswerSchema.Type;

/**
 * Reads a hook's JSON answer.
 */
const decodeHookAnswer = Schema.decodeUnknownOption(Schema.fromJsonString(HookAnswerSchema));

/**
 * What a hook's plain text on standard output says beyond the text: nothing.
 */
const PLAIN_TEXT: HookAnswer = {};

/**
 * The word of the page's legend for an answer that blocks, by the event: a turn that
 * ends goes on, and a call that ran is objected to.
 */
const blockWord = Match.type<HookEvent>().pipe(
  Match.whenOr('Stop', 'SubagentStop', Function.constant('keeps working')),
  Match.whenOr('PostToolUse', 'PostToolUseFailure', 'PreToolUse', 'SessionStart', 'UserPromptSubmit', Function.constant('objection')),
  Match.exhaustive,
);

/**
 * The word of the page's legend for what a hook answered to a call of the given event.
 */
const legendWord = (event: HookEvent, { exitCode, stdout }: HookRun): string => {
  if (exitCode !== 0) {
    return 'refused';
  }

  const { decision, hookSpecificOutput, systemMessage } = Option.getOrElse(decodeHookAnswer(stdout), Function.constant(PLAIN_TEXT));

  if (Predicate.isNotUndefined(decision)) {
    return blockWord(event);
  }

  if (Predicate.isNotUndefined(hookSpecificOutput?.permissionDecision)) {
    return 'question';
  }

  if (Predicate.isNotUndefined(systemMessage)) {
    return 'message';
  }

  return 'note';
};

/**
 * What the hook makes of the given Decision on a call of the given event, in the page's words.
 */
const answered = Effect.fn('answered')(function* (event: HookEvent, decision: Decision) {
  const policy: Policy = {
    events: [event],
    failMode: 'closed',
    id: PolicyIdSchema.make('tests-run'),
    run: Function.constant(Effect.succeed(decision)),
    timeout: Duration.seconds(10),
  };

  const run = yield* runHook([policy], hookInputOf(event));

  assert.include(String.concat(run.stdout, run.stderr), SAID, `${decision._tag} on ${event} says nothing`);

  return legendWord(event, run);
});

/**
 * The row of the table for an event as the kit answers: the event, then what each Decision does.
 */
const answeredRow = Effect.fn('answeredRow')(function* (event: HookEvent) {
  const words = yield* Effect.forEach(
    DECISIONS,
    (decision) => {
      return answered(event, decision);
    },
    {
      concurrency: 1,
    },
  );

  return [event, ...words];
});

/**
 * The cells of a row of a Markdown table, without code marks.
 */
const rowCells = (line: string): readonly string[] => {
  return Array.filterMap(String.split(line, '|'), (cell) => {
    return pipe(cell, String.trim, String.replaceAll('`', ''), Result.liftPredicate(String.isNonEmpty, Function.constVoid));
  });
};

/**
 * The rows of the page's table of Decisions below its header, each led by its event.
 */
const decisionRows = (page: string): readonly (readonly string[])[] => {
  const fromHeader = pipe(
    String.split(page, '\n'),
    Array.map(rowCells),
    Array.dropWhile((cells) => {
      return Array.join(cells, '|') !== Array.join(HEADER, '|');
    }),
  );

  // The line below the header holds dashes alone.
  return Array.takeWhile(Array.drop(fromHeader, 2), Array.isReadonlyArrayNonEmpty);
};

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt('/work/repository', 'feat/cart')])), {
  buildPerTest: true,
})('The table of what a Decision does', (it) => {
  it.effect('has a row for every event, each cell what the hook answers there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const page = yield* fileSystem.readFileString(PAGE);

      const answers = yield* Effect.forEach(HookEventSchema.literals, answeredRow, {
        concurrency: 1,
      });

      assert.sameDeepMembers([...decisionRows(page)], answers);
    });
  });
});
