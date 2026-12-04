import { Array, type Duration, type FileSystem, Function, Option, type Path, Predicate, Result, Schema } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import type { ConfigAdapters } from '#src/features/config/model/config-adapters.ts';
import type { PolicyConstructorName } from '#src/features/config/model/harness-config.ts';
import type { Forge } from '#src/features/forge/model/forge.ts';
import { type FailMode, type Policy, type PolicyId, PolicyIdSchema, type PolicyOverride } from '#src/features/hook/model/policy.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import type { SessionState } from '#src/features/session/api/session-state.ts';
import type { Tracker } from '#src/features/tracker/model/tracker.ts';

/**
 * The services a constructor's Policy may use in its `run` and `afterVerdict`: processes, files, paths, the session
 * state, the `Forge` and the `Tracker` the configuration's `forge` and `tracker` adapters answer, and the configured
 * adapters themselves (`ConfigAdapters`). `PolicySource` provides them where the configured Policies are listed, so a
 * rule only names what it uses; it also provides the loaded configuration's files as the reference `ConfigChain`.
 */
export type ConstructorServices = ChildProcessSpawner.ChildProcessSpawner | ConfigAdapters | FileSystem.FileSystem | Forge | Path.Path | SessionState | Tracker;

/**
 * What a constructor builds from its options: the parts of a Policy that do not come from the entry itself, which may
 * use the {@link ConstructorServices}, the folder it works in (`PolicyRoot`) and the repository's project
 * (`ProjectResolver`).
 */
export type PolicyRule = Omit<Policy<ConstructorServices | PolicyServices>, 'failMode' | 'id' | 'override' | 'timeout'>;

/**
 * What a constructor's `make` learns of the entry it builds a rule for: the folder of the configuration file that
 * names it (`configFolder`, none for a rule built alone), which its relative paths start from; its `id`, which a stop
 * check keys its marker by
 * (`stopCheck`), and its `override`, which a rule reads only to word or widen what the override already lets through
 * (the command Policy's allow items in its allow file).
 */
export interface ConstructedEntry {
  readonly configFolder: Option.Option<string>;
  readonly id: PolicyId;
  readonly override: Option.Option<PolicyOverride>;
}

/**
 * The entry `requireRule` builds a rule for: the id is the constructor's name when none is given, as in a test of the
 * rule alone, and the override and the configuration's folder none.
 */
export interface RuleEntry {
  readonly configFolder?: string;
  readonly id?: PolicyId;
  readonly override?: PolicyOverride;
}

/**
 * A Policy constructor, as the configuration loader uses it:
 *
 * - `name`: what an entry's `use` names it by.
 * - `options`: the Schema of its options, which the docs site's reference renders as JSON Schema.
 * - `failMode`: the default an entry may override.
 * - `hintFacts`: the placeholders besides the call's (`{branch}`, `{command}`, `{path}`) that an entry's `hint` may name
 *   because the Policy's refusals carry them as `facts`; none for most.
 * - `timeoutFor`: the timeout of the Policy built from the given options, which an entry's `timeoutMillis` overrides;
 *   the constructor's `timeout` unless it derives one from its options (`timeoutOf`).
 * - `defaultId`: the id of the entry with its default options that every configuration holds, added to the root of its
 *   `extend` chain when no entry of that file uses the constructor; none for a constructor that runs only where an entry
 *   names it.
 * - `requireRule`: decodes the entry's options and builds the Policy's rule from them and the entry's `id` and
 *   `override` ({@link RuleEntry}).
 * - `requireLoosenings`: decodes the options of an extended configuration's entry and of the entry that overrides it,
 *   and names each way the second loosens the first; none when it only tightens it.
 *
 * Build one with {@link policyConstructor}.
 */
export interface PolicyConstructor {
  readonly defaultId: Option.Option<PolicyId>;
  readonly failMode: FailMode;
  readonly hintFacts: readonly string[];
  readonly name: PolicyConstructorName;
  readonly options: Schema.Top;
  readonly requireLoosenings: (central: Schema.Json, local: Schema.Json) => Result.Result<readonly string[], Schema.SchemaError>;
  readonly requireRule: (options: Schema.Json, entry?: RuleEntry) => Result.Result<PolicyRule, Schema.SchemaError>;
  readonly timeoutFor: (options: Schema.Json) => Duration.Duration;
}

/**
 * How a constructor is defined, typed by its options:
 *
 * - `options`: the Schema of its options, whose defaults an entry without options gets.
 * - `defaultId`: makes the Policy on by default under this id (see {@link PolicyConstructor}).
 * - `hintFacts`: the names of the facts the Policy's refusals carry, which an entry's `hint` may use as placeholders.
 * - `make`: builds the Policy's rule from decoded options and the entry's `id` and `override` ({@link ConstructedEntry}).
 * - `loosenings`: names each way the local options loosen the central ones (narrower allows are fine, wider ones are
 *   not). Without it, a local entry must keep the central options unchanged, since nothing can tell a change that
 *   tightens from one that loosens.
 * - `timeout`: the Policy's timeout; with `timeoutOf`, only for options that do not decode.
 * - `timeoutOf`: derives the Policy's timeout from decoded options, such as a deadline of its own that the timeout
 *   must cover, so the Policy says why it could not finish before the dispatcher stops it.
 */
export interface PolicyConstructorDefinition<Options> {
  readonly defaultId?: PolicyId;
  readonly failMode: FailMode;
  readonly hintFacts?: readonly string[];
  readonly loosenings?: (central: Options, local: Options) => readonly string[];
  readonly make: (options: Options, entry: ConstructedEntry) => PolicyRule;
  readonly name: PolicyConstructorName;
  readonly options: Schema.Decoder<Options>;
  readonly timeout: Duration.Duration;
  readonly timeoutOf?: (options: Options) => Duration.Duration;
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
const unchangedOptions = (central: Schema.Json, local: Schema.Json) => {
  if (sameOptions(central, local)) {
    return Array.empty<string>();
  }

  return CHANGED_OPTIONS;
};

/**
 * Decodes a constructor's written options, refusing a key its schema does not name, so a misspelt option (`denyWrite`)
 * fails the configuration instead of leaving the Policy looser than written.
 */
const optionsDecoder = <Options>(definition: PolicyConstructorDefinition<Options>) => {
  return Schema.decodeUnknownResult(definition.options, {
    onExcessProperty: 'error',
  });
};

/**
 * The `requireRule` of a constructor: decodes written options and builds the rule from them and the entry's id (the
 * constructor's name when none is given) and override.
 */
const ruleBuilder = <Options>(definition: PolicyConstructorDefinition<Options>): PolicyConstructor['requireRule'] => {
  const decodeOptions = optionsDecoder(definition);

  return (options, entry = {}) => {
    return Result.map(decodeOptions(options), (decoded) => {
      return definition.make(decoded, {
        configFolder: Option.fromUndefinedOr(entry.configFolder),
        id: entry.id ?? PolicyIdSchema.make(definition.name),
        override: Option.fromUndefinedOr(entry.override),
      });
    });
  };
};

/**
 * Builds a constructor the configuration loader can use from its typed definition.
 */
export const policyConstructor = <Options>(definition: PolicyConstructorDefinition<Options>): PolicyConstructor => {
  const decodeOptions = optionsDecoder(definition);
  const { loosenings, timeoutOf } = definition;

  return {
    defaultId: Option.fromUndefinedOr(definition.defaultId),
    failMode: definition.failMode,
    hintFacts: definition.hintFacts ?? [],
    name: definition.name,
    options: definition.options,
    requireLoosenings: (central, local) => {
      if (Predicate.isUndefined(loosenings)) {
        return Result.succeed(unchangedOptions(central, local));
      }

      return Result.map(Result.all([decodeOptions(central), decodeOptions(local)]), ([centralOptions, localOptions]) => {
        return loosenings(centralOptions, localOptions);
      });
    },
    requireRule: ruleBuilder(definition),
    timeoutFor: (options) => {
      if (Predicate.isUndefined(timeoutOf)) {
        return definition.timeout;
      }

      return Result.match(decodeOptions(options), {
        onFailure: Function.constant(definition.timeout),
        onSuccess: timeoutOf,
      });
    },
  };
};
