import { Brand, Effect, type FileSystem, Function, type Path, Predicate, type Schema, Struct } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { type ConstructedEntry, type ConstructorServices, type PolicyConstructor, policyConstructor, type PolicyConstructorDefinition, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy } from '#src/features/hook/model/policy.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * Which hook calls a built-in Policy runs for, known when the configuration loads: its events, tools and agent types.
 */
export type RuleMatchers = Pick<PolicyRule, 'agentTypes' | 'events' | 'onSettingsSync' | 'tools'>;

/**
 * How a Policy decides one call.
 */
export type RuleRun = PolicyRule['run'];

/**
 * How a Policy decides one call, with the services `Extra` still left to its context (a rule whose tests provide their
 * own `GitReads`, say).
 */
export type RuleRunWith<Extra> = Policy<ConstructorServices | Extra | PolicyServices>['run'];

/**
 * A built-in Policy's gate: whether a call its matchers name needs the rule at all, answered before the rule's module
 * loads. It stays light (a few file reads, no process, nothing the rule's module imports) and cannot fail.
 */
export type RuleGate = (input: HookInput) => Effect.Effect<boolean, never, FileSystem.FileSystem | Path.Path>;

/**
 * What a Policy does once the call's Verdict is known.
 */
export type RuleAfterVerdict = NonNullable<PolicyRule['afterVerdict']>;

/**
 * How a built-in constructor is defined: as a {@link PolicyConstructorDefinition}, but with its rule split in two.
 *
 * - The descriptor, loaded on every hook call with the configuration: the name, options Schema, fail mode, timeouts and
 *   loosenings, and the matchers, the events, tools and agent types the rule runs for.
 * - The rule, loaded on demand from a module of its own.
 * - The gate, from the descriptor's own imports: where it gives one, a call it turns away is allowed before the rule's
 *   module loads.
 *
 * The module loads the first time a call the matchers name reaches the rule, so a configuration without the
 * constructor, and a call of an event it does not answer, never loads it.
 *
 * The constructor it builds carries the name and the options Schema as types, so that `defineConfig` types an entry's
 * options by its `use` from them.
 */
export interface BuiltInConstructorDefinition<Options, Rules, Name extends string = string, Encoded = unknown> extends Omit<PolicyConstructorDefinition<Options>, 'make' | 'name' | 'options'> {
  /**
   * The gate, from the descriptor's own imports: where it gives one, a call it turns away is allowed before the rule's
   * module loads, so a Policy that has nothing to do on most calls its matchers name costs them no load.
   */
  readonly admits?: (options: Options, entry: ConstructedEntry) => RuleGate;
  /**
   * Builds what the Policy does once the call's Verdict is known from the rule's module, the options and the entry;
   * without a `decide` every call is allowed and the rule's work is this.
   */
  readonly afterVerdict?: (rules: Rules, options: Options, entry: ConstructedEntry) => RuleAfterVerdict;
  /**
   * Builds the rule's `run` from the rule's module, the options and the entry; without it every call is allowed and the
   * rule's work is its `afterVerdict`, built likewise.
   */
  readonly decide?: (rules: Rules, options: Options, entry: ConstructedEntry) => RuleRun;
  /**
   * The events, tools and agent types the rule runs for.
   */
  readonly matchers: (options: Options) => RuleMatchers;
  /**
   * The plain text an entry's `use` names the constructor by.
   */
  readonly name: Name;
  /**
   * A Schema whose encoded side is the options as an entry writes them.
   */
  readonly options: Schema.Codec<Options, Encoded>;
  /**
   * The dynamic `import(…)` of the rule's module, named `<constructor name>-rule.ts`, which `vp pack` writes into a
   * chunk of its own; loaded on demand.
   */
  readonly rules: () => Promise<Rules>;
}

/**
 * The key of the types a built-in constructor carries, which no value holds.
 */
declare const BuiltInEntryType: unique symbol;

/**
 * A Policy constructor built by {@link builtInConstructor}, the only kind `BUILT_IN_CONSTRUCTORS` lists. It carries, as
 * types only, the name an entry's `use` gives it and its options as an entry writes them.
 */
export type BuiltInConstructor<Name extends string = string, Encoded = unknown, Options = unknown> = Brand.Brand<'BuiltInConstructor'> &
  PolicyConstructor<Options> & {
    readonly [BuiltInEntryType]?: {
      readonly name: Name;
      readonly options: Encoded;
    };
  };

/**
 * The `run` of a rule that decides nothing: every call is allowed.
 */
const allowEveryCall: RuleRun = Function.constant(Effect.succeed(DecisionSchema.cases.Allow.make({})));

/**
 * The `run` behind a gate: a call the gate admits goes to the given `run`; any other is allowed without it, so the
 * rule's module does not load for it.
 */
const gatedRun = (gate: RuleGate, run: RuleRun): RuleRun => {
  return (input) => {
    return Effect.flatMap(gate(input), (admitted) => {
      if (!admitted) {
        return allowEveryCall(input);
      }

      return run(input);
    });
  };
};

/**
 * The rule a built-in constructor builds for an entry: the matchers at once, the `run` and `afterVerdict` from the
 * rule's module once a call reaches them (and its gate, where it has one, admits the call), through the given load of
 * it.
 */
const onDemandRule = <Options, Rules>(definition: BuiltInConstructorDefinition<Options, Rules>, loaded: Effect.Effect<Rules>) => {
  const { admits, afterVerdict, decide, matchers } = definition;

  return (options: Options, entry: ConstructedEntry): PolicyRule => {
    const decided: RuleRun = Predicate.isUndefined(decide)
      ? allowEveryCall
      : (input) => {
          return Effect.flatMap(loaded, (module) => {
            return decide(module, options, entry)(input);
          });
        };

    const rule: PolicyRule = {
      ...matchers(options),
      run: Predicate.isUndefined(admits) ? decided : gatedRun(admits(options, entry), decided),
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
export const builtInConstructor = <const Name extends string, Options, Encoded, Rules>(definition: BuiltInConstructorDefinition<Options, Rules, Name, Encoded>): BuiltInConstructor<Name, Encoded, Options> => {
  const markBuiltIn = Brand.nominal<BuiltInConstructor<Name, Encoded, Options>>();

  return markBuiltIn(
    policyConstructor({
      ...Struct.omit(definition, ['admits', 'afterVerdict', 'decide', 'matchers', 'name', 'rules']),
      make: onDemandRule(definition, loadChunk(definition.rules)),
      name: PolicyConstructorNameSchema.make(definition.name),
    }),
  );
};
