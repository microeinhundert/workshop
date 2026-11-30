import { Brand, Effect, Function, Predicate, Struct } from 'effect';

import { type ConstructedEntry, type PolicyConstructor, policyConstructor, type PolicyConstructorDefinition, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * Which hook calls a built-in Policy runs for, known when the configuration loads: its events, tools and agent types.
 */
export type RuleMatchers = Pick<PolicyRule, 'agentTypes' | 'events' | 'tools'>;

/**
 * How a Policy decides one call.
 */
export type RuleRun = PolicyRule['run'];

/**
 * What a Policy does once the call's Verdict is known.
 */
export type RuleAfterVerdict = NonNullable<PolicyRule['afterVerdict']>;

/**
 * How a built-in constructor is defined: as a {@link PolicyConstructorDefinition}, but with its rule split in two.
 *
 * - The descriptor, loaded on every hook call with the configuration: the name, options Schema, fail mode, timeouts and
 *   loosenings, and `matchers`, the events, tools and agent types the rule runs for.
 * - The rule, loaded on demand: `rules` is the dynamic `import(…)` of its module, named `<constructor name>-rule.ts`,
 *   which `vp pack` writes into a chunk of its own. `decide` builds the rule's `run` from that module, the options and
 *   the entry; without it every call is allowed and the rule's work is its `afterVerdict`, built likewise.
 *
 * The module loads the first time a call the matchers name reaches the rule, so a configuration without the constructor,
 * and a call of an event it does not answer, never loads it.
 */
export interface BuiltInConstructorDefinition<Options, Rules> extends Omit<PolicyConstructorDefinition<Options>, 'make'> {
  readonly afterVerdict?: (rules: Rules, options: Options, entry: ConstructedEntry) => RuleAfterVerdict;
  readonly decide?: (rules: Rules, options: Options, entry: ConstructedEntry) => RuleRun;
  readonly matchers: (options: Options) => RuleMatchers;
  readonly rules: () => Promise<Rules>;
}

/**
 * A Policy constructor built by {@link builtInConstructor}, the only kind `BUILT_IN_CONSTRUCTORS` lists.
 */
export type BuiltInConstructor = Brand.Brand<'BuiltInConstructor'> & PolicyConstructor;

/**
 * Marks a constructor as built in.
 */
const BuiltInConstructor = Brand.nominal<BuiltInConstructor>();

/**
 * The `run` of a rule that decides nothing: every call is allowed.
 */
const allowEveryCall: RuleRun = Function.constant(Effect.succeed(DecisionSchema.cases.Allow.make({})));

/**
 * The rule a built-in constructor builds for an entry: the matchers at once, the `run` and `afterVerdict` from the rule's
 * module once a call reaches them, through the given load of it.
 */
const onDemandRule = <Options, Rules>(definition: BuiltInConstructorDefinition<Options, Rules>, loaded: Effect.Effect<Rules>) => {
  const { afterVerdict, decide, matchers } = definition;

  return (options: Options, entry: ConstructedEntry): PolicyRule => {
    const rule: PolicyRule = {
      ...matchers(options),
      run: Predicate.isUndefined(decide)
        ? allowEveryCall
        : (input) => {
            return Effect.flatMap(loaded, (module) => {
              return decide(module, options, entry)(input);
            });
          },
    };

    if (Predicate.isUndefined(afterVerdict)) {
      return rule;
    }

    return {
      ...rule,
      afterVerdict: (input, verdict) => {
        return Effect.flatMap(loaded, (module) => {
          return afterVerdict(module, options, entry)(input, verdict);
        });
      },
    };
  };
};

/**
 * Builds a built-in constructor whose rule loads on demand: the descriptor is all a hook call loads with the
 * configuration, and the rule's module loads through `loadChunk` the first time a call it runs for reaches it.
 */
export const builtInConstructor = <Options, Rules>(definition: BuiltInConstructorDefinition<Options, Rules>): BuiltInConstructor => {
  return BuiltInConstructor(
    policyConstructor({
      ...Struct.omit(definition, ['afterVerdict', 'decide', 'matchers', 'rules']),
      make: onDemandRule(definition, loadChunk(definition.rules)),
    }),
  );
};
