import { Array, type Duration, Effect, Predicate, Schema } from 'effect';

import type { PolicyConstructorName } from '#src/features/config/model/harness-config.ts';
import type { FailMode, Policy } from '#src/features/hook/model/policy.ts';

/**
 * What a constructor builds from its options: the parts of a Policy that do not come from the entry itself.
 */
export type PolicyRule = Omit<Policy, 'failMode' | 'id' | 'timeout'>;

/**
 * Configuration options as they are written: JSON, which the constructor decodes.
 */
type WrittenOptions = Schema.Json;

/**
 * A Policy constructor, as the configuration loader uses it:
 *
 * - `name`: what an entry's `use` names it by.
 * - `failMode`, `timeout`: the defaults an entry may override.
 * - `rule`: decodes the entry's options and builds the Policy's rule from them.
 * - `loosenings`: decodes the options of an extended configuration's entry and of the entry that overrides it, and
 *   names each way the second loosens the first; none when it only tightens it.
 *
 * Build one with {@link policyConstructor}.
 */
export interface PolicyConstructor {
  readonly failMode: FailMode;
  readonly loosenings: (central: WrittenOptions, local: WrittenOptions) => Effect.Effect<readonly string[], Schema.SchemaError>;
  readonly name: PolicyConstructorName;
  readonly rule: (options: WrittenOptions) => Effect.Effect<PolicyRule, Schema.SchemaError>;
  readonly timeout: Duration.Duration;
}

/**
 * How a constructor is defined, typed by its options:
 *
 * - `options`: the Schema of its options.
 * - `make`: builds the Policy's rule from decoded options.
 * - `loosenings`: names each way the local options loosen the central ones (narrower allows are fine, wider ones are
 *   not). Without it, a local entry must keep the central options unchanged, since nothing can tell a change that
 *   tightens from one that loosens.
 */
export interface PolicyConstructorDefinition<Options> {
  readonly failMode: FailMode;
  readonly loosenings?: (central: Options, local: Options) => readonly string[];
  readonly make: (options: Options) => PolicyRule;
  readonly name: PolicyConstructorName;
  readonly options: Schema.Decoder<Options>;
  readonly timeout: Duration.Duration;
}

/**
 * Tells options written the same way apart from options written differently.
 */
const sameOptions = Schema.toEquivalence(Schema.Json);

/**
 * What a constructor without its own `loosenings` reports for changed options.
 */
const CHANGED_OPTIONS = ['changes options its constructor cannot compare; keep them as the extended configuration has them'];

/**
 * The loosenings of options a constructor cannot compare: none when they are written the same way, else one.
 */
const unchangedOptions = (central: WrittenOptions, local: WrittenOptions) => {
  if (sameOptions(central, local)) {
    return Array.empty<string>();
  }

  return CHANGED_OPTIONS;
};

/**
 * Builds a constructor the configuration loader can use from its typed definition.
 */
export const policyConstructor = <Options>(definition: PolicyConstructorDefinition<Options>): PolicyConstructor => {
  const decodeOptions = Schema.decodeUnknownEffect(definition.options);
  const { loosenings } = definition;

  return {
    failMode: definition.failMode,
    loosenings: Effect.fn('loosenings')(function* (central: WrittenOptions, local: WrittenOptions) {
      if (Predicate.isUndefined(loosenings)) {
        return unchangedOptions(central, local);
      }

      const centralOptions = yield* decodeOptions(central);
      const localOptions = yield* decodeOptions(local);

      return loosenings(centralOptions, localOptions);
    }),
    name: definition.name,
    rule: Effect.fn('rule')(function* (options: WrittenOptions) {
      const decoded = yield* decodeOptions(options);

      return definition.make(decoded);
    }),
    timeout: definition.timeout,
  };
};
