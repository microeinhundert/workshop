import { entryConstructor } from '@microeinhundert/kit-foundation';
import { type Duration, type FileSystem, Function, Option, type Path, Result, type Schema } from 'effect';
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
 * rule only names what it uses.
 */
export type ConstructorServices = ChildProcessSpawner.ChildProcessSpawner | ConfigAdapters | FileSystem.FileSystem | Forge | Path.Path | SessionState | Tracker;

/**
 * What a constructor builds from its options: the parts of a Policy that do not come from the entry itself, which may
 * use the {@link ConstructorServices}, the folder it works in (`PolicyRoot`) and the repository's project
 * (`ProjectResolver`).
 */
export type PolicyRule = Omit<Policy<ConstructorServices | PolicyServices>, 'failMode' | 'id' | 'override' | 'timeout'>;

/**
 * What a constructor's `make` learns of the entry it builds a rule for.
 */
export interface ConstructedEntry {
  /**
   * The folder of the configuration file that names the entry (none for a rule built alone), which its relative paths
   * start from.
   */
  readonly configFolder: Option.Option<string>;
  /**
   * The fail mode of the entry's Policy, which a rule reads only to answer for itself what the dispatcher would answer
   * by it: a command that did not finish.
   */
  readonly failMode: FailMode;
  /**
   * The entry's id, which a stop check keys its marker by (`stopCheck`).
   */
  readonly id: PolicyId;
  /**
   * The entry's override, which a rule reads only to word or widen what the override already lets through (the command
   * Policy's allow items in its allow file).
   */
  readonly override: Option.Option<PolicyOverride>;
  /**
   * The timeout of the entry's Policy, which a rule reads only to end what it runs before the dispatcher ends the rule.
   */
  readonly timeout: Duration.Duration;
}

/**
 * The entry `requireRule` builds a rule for: the id is the constructor's name when none is given, as in a test of the
 * rule alone, the fail mode and the timeout the constructor's, and the override and the configuration's folder none.
 */
export interface RuleEntry {
  readonly configFolder?: string;
  readonly failMode?: FailMode;
  readonly id?: PolicyId;
  readonly override?: PolicyOverride;
  readonly timeout?: Duration.Duration;
}

/**
 * A Policy constructor, as the configuration loader uses it.
 *
 * Build one with {@link policyConstructor}. Its `Options` type is what the written options decode to; a list of
 * constructors of any options takes the default.
 */
export interface PolicyConstructor<Options = unknown> {
  /**
   * Decodes written options to the options the Policy's rule reads, with their type; the Schema's failure when they do
   * not decode.
   */
  readonly decodeOptions: (options: Schema.Json) => Result.Result<Options, Schema.SchemaError>;
  /**
   * The default an entry may override.
   */
  readonly failMode: FailMode;
  /**
   * The placeholders besides the call's (`{branch}`, `{command}`, `{path}`) that an entry's `hint` may name because the
   * Policy's refusals carry them as `facts`; none for most.
   */
  readonly hintFacts: readonly string[];
  /**
   * What an entry's `use` names it by.
   */
  readonly name: PolicyConstructorName;
  /**
   * The Schema of its options, which the docs site's reference renders as JSON Schema.
   */
  readonly options: Schema.Top;
  /**
   * Decodes the options of an extended configuration's entry and of the entry that overrides it, and names each way the
   * second loosens the first; none when it only tightens it.
   */
  readonly requireLoosenings: (central: Schema.Json, local: Schema.Json) => Result.Result<readonly string[], Schema.SchemaError>;
  /**
   * Nothing when the written options decode, the Schema's failure otherwise; the failure names the field.
   */
  readonly requireOptions: (options: Schema.Json) => Result.Result<void, Schema.SchemaError>;
  /**
   * Decodes the entry's options and builds the Policy's rule from them and the entry's other fields
   * ({@link RuleEntry}).
   */
  readonly requireRule: (options: Schema.Json, entry?: RuleEntry) => Result.Result<PolicyRule, Schema.SchemaError>;
  /**
   * The timeout of the Policy built from the given options, which an entry's `timeoutMillis` overrides; the
   * constructor's `timeout` unless it derives one from its options (`timeoutOf`).
   */
  readonly timeoutFor: (options: Schema.Json) => Duration.Duration;
}

/**
 * How a constructor is defined, typed by its options.
 */
export interface PolicyConstructorDefinition<Options> {
  readonly failMode: FailMode;
  /**
   * The names of the facts the Policy's refusals carry, which an entry's `hint` may use as placeholders.
   */
  readonly hintFacts?: readonly string[];
  /**
   * Names each way the local options loosen the central ones (narrower allows are fine, wider ones are not). Without
   * it, a local entry must keep the central options unchanged, since nothing can tell a change that tightens from one
   * that loosens.
   */
  readonly loosenings?: (central: Options, local: Options) => readonly string[];
  /**
   * Builds the Policy's rule from decoded options and the entry's other fields ({@link ConstructedEntry}).
   */
  readonly make: (options: Options, entry: ConstructedEntry) => PolicyRule;
  readonly name: PolicyConstructorName;
  /**
   * The Schema of its options, whose defaults an entry without options gets.
   */
  readonly options: Schema.Decoder<Options>;
  /**
   * The Policy's timeout; with `timeoutOf`, only for options that do not decode.
   */
  readonly timeout: Duration.Duration;
  /**
   * Derives the Policy's timeout from decoded options, such as a deadline of its own that the timeout must cover, so
   * the Policy says why it could not finish before the dispatcher stops it.
   */
  readonly timeoutOf?: (options: Options) => Duration.Duration;
}

/**
 * The timeout of a constructor's Policy for decoded options: the one it derives from them, else its own.
 */
const derivedTimeout = <Options>({ timeout, timeoutOf = Function.constant(timeout) }: PolicyConstructorDefinition<Options>, options: Options) => {
  return timeoutOf(options);
};

/**
 * The `requireRule` of a constructor: decodes written options and builds the rule from them and the entry, whose id is
 * the constructor's name when it gives none, and whose fail mode and timeout are then the constructor's.
 */
const ruleBuilder = <Options>(definition: PolicyConstructorDefinition<Options>, decodeOptions: (options: Schema.Json) => Result.Result<Options, Schema.SchemaError>): PolicyConstructor['requireRule'] => {
  return (options, entry = {}) => {
    return Result.map(decodeOptions(options), (decoded) => {
      return definition.make(decoded, {
        configFolder: Option.fromUndefinedOr(entry.configFolder),
        failMode: entry.failMode ?? definition.failMode,
        id: entry.id ?? PolicyIdSchema.make(definition.name),
        override: Option.fromUndefinedOr(entry.override),
        timeout: entry.timeout ?? derivedTimeout(definition, decoded),
      });
    });
  };
};

/**
 * Builds a constructor the configuration loader can use from its typed definition: the generic part (its name, options,
 * option decoding and loosenings) from `entryConstructor` of `@microeinhundert/kit-foundation`, and what a
 * Policy adds (its fail mode, hint facts, timeout and rule).
 */
export const policyConstructor = <Options>(definition: PolicyConstructorDefinition<Options>): PolicyConstructor<Options> => {
  const generic = entryConstructor(definition);
  const { decodeOptions } = generic;

  return {
    decodeOptions,
    failMode: definition.failMode,
    hintFacts: definition.hintFacts ?? [],
    name: definition.name,
    options: definition.options,
    requireLoosenings: generic.requireLoosenings,
    requireOptions: (options) => {
      return Result.map(decodeOptions(options), Function.constVoid);
    },
    requireRule: ruleBuilder(definition, decodeOptions),
    timeoutFor: (options) => {
      return Result.match(decodeOptions(options), {
        onFailure: Function.constant(definition.timeout),
        onSuccess: (decoded) => {
          return derivedTimeout(definition, decoded);
        },
      });
    },
  };
};
