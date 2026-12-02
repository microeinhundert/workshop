import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Function, Number, Ref, Schema } from 'effect';

import { builtInConstructor, type BuiltInConstructorDefinition, type RuleAfterVerdict, type RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options of the stand-in constructor: the reason its rule denies with.
 */
const StandInOptionsSchema = Schema.Struct({
  reason: Schema.NonEmptyString,
});

/**
 * The options of the stand-in constructor, decoded.
 */
type StandInOptions = typeof StandInOptionsSchema.Type;

/**
 * A stand-in rule module: its rule denies with the given reason, and its work after the Verdict counts itself.
 */
interface StandInRules {
  readonly deny: (reason: string) => RuleRun;
  readonly note: () => RuleAfterVerdict;
}

/**
 * The stand-in rule module, counting its work after the Verdict in the given reference.
 */
const standInRules = (afterVerdicts: Ref.Ref<number>): StandInRules => {
  return {
    deny: (reason: string) => {
      return Function.constant(
        Effect.succeed(
          DecisionSchema.cases.Deny.make({
            fix: 'Do something else.',
            reason,
          }),
        ),
      );
    },
    note: () => {
      return Function.constant(Ref.update(afterVerdicts, Number.increment));
    },
  };
};

/**
 * The definition of a stand-in built-in constructor over the given rule module, which counts each time it is loaded.
 */
const standInDefinition = (loads: Ref.Ref<number>, afterVerdicts: Ref.Ref<number>, decides: boolean): BuiltInConstructorDefinition<StandInOptions, StandInRules> => {
  /**
   * Loads the stand-in rule module, counting the load.
   */
  const rules = () => {
    return Effect.runPromise(Effect.as(Ref.update(loads, Number.increment), standInRules(afterVerdicts)));
  };

  const shared: BuiltInConstructorDefinition<StandInOptions, StandInRules> = {
    afterVerdict: (module) => {
      return module.note();
    },
    failMode: 'closed',
    matchers: Function.constant({
      events: ['PreToolUse'],
      tools: ['Bash'],
    }),
    name: 'stand-in',
    options: StandInOptionsSchema,
    rules,
    timeout: Duration.seconds(1),
  };

  if (!decides) {
    return shared;
  }

  return {
    ...shared,
    decide: (module, options) => {
      return module.deny(options.reason);
    },
  };
};

/**
 * A stand-in built-in constructor over the given rule module, which counts each time it is loaded.
 */
const standIn = (loads: Ref.Ref<number>, afterVerdicts: Ref.Ref<number>, decides: boolean) => {
  return builtInConstructor(standInDefinition(loads, afterVerdicts, decides));
};

/**
 * The Bash call the stand-in's rule is asked about, from the folder it is placed in.
 */
const CALL = preToolUse('ls');

/**
 * The stand-in's options as an entry writes them.
 */
const REFUSING = {
  reason: 'No.',
};

layer(SESSION_STATE_LAYER)('builtInConstructor', (it) => {
  it.effect('gives the matchers at once and loads the rule module only once a call reaches the rule', () => {
    return Effect.gen(function* () {
      const loads = yield* Ref.make(0);
      const afterVerdicts = yield* Ref.make(0);
      const rule = yield* Effect.fromResult(standIn(loads, afterVerdicts, true).requireRule(REFUSING));
      const before = yield* Ref.get(loads);
      const decision = yield* rule.run(CALL).pipe(placedAt(CALL.cwd));
      const after = yield* Ref.get(loads);

      assert.deepStrictEqual([rule.events, rule.tools, before, after, decision._tag], [['PreToolUse'], ['Bash'], 0, 1, 'Deny']);
    });
  });

  it.effect('allows every call without loading the rule module when it only acts after the Verdict, then loads it there', () => {
    return Effect.gen(function* () {
      const loads = yield* Ref.make(0);
      const afterVerdicts = yield* Ref.make(0);
      const rule = yield* Effect.fromResult(standIn(loads, afterVerdicts, false).requireRule(REFUSING));
      const decision = yield* rule.run(CALL).pipe(placedAt(CALL.cwd));
      const beforeVerdict = yield* Ref.get(loads);

      yield* (rule.afterVerdict?.(CALL, mergeDecisions([])) ?? Effect.void).pipe(placedAt(CALL.cwd));

      const counts = [beforeVerdict, yield* Ref.get(loads), yield* Ref.get(afterVerdicts)];

      assert.deepStrictEqual([decision._tag, counts], ['Allow', [0, 1, 1]]);
    });
  });

  it.effect('allows a call its gate turns away without loading the rule module, and decides one the gate lets in', () => {
    return Effect.gen(function* () {
      const loads = yield* Ref.make(0);
      const afterVerdicts = yield* Ref.make(0);
      const definition = standInDefinition(loads, afterVerdicts, true);

      /**
       * The stand-in behind a gate that admits every call, or none.
       */
      const constructor = (admitted: boolean) => {
        return builtInConstructor({
          ...definition,
          admits: Function.constant(Function.constant(Effect.succeed(admitted))),
        });
      };

      const turnedAway = yield* Effect.fromResult(constructor(false).requireRule(REFUSING));
      const away = yield* turnedAway.run(CALL).pipe(placedAt(CALL.cwd));
      const loadsAway = yield* Ref.get(loads);
      const letIn = yield* Effect.fromResult(constructor(true).requireRule(REFUSING));
      const inside = yield* letIn.run(CALL).pipe(placedAt(CALL.cwd));

      assert.deepStrictEqual([away._tag, loadsAway, inside._tag, yield* Ref.get(loads)], ['Allow', 0, 'Deny', 1]);
    });
  });
});
