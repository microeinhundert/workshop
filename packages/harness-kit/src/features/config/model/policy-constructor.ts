import { Array, type Duration, type FileSystem, Option, type Path, Predicate, Result, Schema } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import type { PolicyConstructorName } from '#src/features/config/model/harness-config.ts';
import type { FailMode, Policy, PolicyId, PolicyOverride } from '#src/features/hook/model/policy.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import type { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * The services a constructor's Policy may use in its `run` and `afterVerdict`: processes, files, paths and the session
 * state. `PolicySource` provides them where the configured Policies are listed, so a rule only names what it uses; it
 * also provides the loaded configuration's files as the reference `ConfigChain`.
 */
export type ConstructorServices = ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | SessionState;

/**
 * What a constructor builds from its options: the parts of a Policy that do not come from the entry itself, which may
 * use the {@link ConstructorServices}, the folder it works in (`PolicyRoot`) and the repository's project
 * (`ProjectResolver`).
 */
export type PolicyRule = Omit<Policy<ConstructorServices | PolicyServices>, 'failMode' | 'id' | 'override' | 'timeout'>;

/**
 * Configuration options as they are written: JSON, which the constructor decodes.
 */
type WrittenOptions = Schema.Json;

/**
 * A Policy constructor, as the configuration loader uses it:
 *
 * - `name`: what an entry's `use` names it by.
 * - `failMode`, `timeout`: the defaults an entry may override.
 * - `defaultId`: the id of the entry with its default options that every configuration holds, added to the root of its
 *   `extend` chain when no entry of that file uses the constructor; none for a constructor that runs only where an entry
 *   names it.
 * - `requireRule`: decodes the entry's options and builds the Policy's rule from them and the entry's `override`.
 * - `requireLoosenings`: decodes the options of an extended configuration's entry and of the entry that overrides it,
 *   and names each way the second loosens the first; none when it only tightens it.
 *
 * Build one with {@link policyConstructor}.
 */
export interface PolicyConstructor {
  readonly defaultId: Option.Option<PolicyId>;
  readonly failMode: FailMode;
  readonly name: PolicyConstructorName;
  readonly requireLoosenings: (central: WrittenOptions, local: WrittenOptions) => Result.Result<readonly string[], Schema.SchemaError>;
  readonly requireRule: (options: WrittenOptions, override?: PolicyOverride) => Result.Result<PolicyRule, Schema.SchemaError>;
  readonly timeout: Duration.Duration;
}

/**
 * How a constructor is defined, typed by its options:
 *
 * - `options`: the Schema of its options, whose defaults an entry without options gets.
 * - `defaultId`: makes the Policy on by default under this id (see {@link PolicyConstructor}).
 * - `make`: builds the Policy's rule from decoded options and the entry's `override`, which a rule reads only to word
 *   or widen what the override already lets through (the command Policy's allow items in its allow file).
 * - `loosenings`: names each way the local options loosen the central ones (narrower allows are fine, wider ones are
 *   not). Without it, a local entry must keep the central options unchanged, since nothing can tell a change that
 *   tightens from one that loosens.
 */
export interface PolicyConstructorDefinition<Options> {
  readonly defaultId?: PolicyId;
  readonly failMode: FailMode;
  readonly loosenings?: (central: Options, local: Options) => readonly string[];
  readonly make: (options: Options, override: Option.Option<PolicyOverride>) => PolicyRule;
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
  const decodeOptions = Schema.decodeUnknownResult(definition.options);
  const { loosenings } = definition;

  return {
    defaultId: Option.fromUndefinedOr(definition.defaultId),
    failMode: definition.failMode,
    name: definition.name,
    requireLoosenings: (central, local) => {
      if (Predicate.isUndefined(loosenings)) {
        return Result.succeed(unchangedOptions(central, local));
      }

      return Result.map(Result.all([decodeOptions(central), decodeOptions(local)]), ([centralOptions, localOptions]) => {
        return loosenings(centralOptions, localOptions);
      });
    },
    requireRule: (options, override) => {
      return Result.map(decodeOptions(options), (decoded) => {
        return definition.make(decoded, Option.fromUndefinedOr(override));
      });
    },
    timeout: definition.timeout,
  };
};
