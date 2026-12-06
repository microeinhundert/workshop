import { type ConfigFile, invalidConfig } from '@microeinhundert/kit-foundation';
import { Array, Context, Duration, Effect, Function, Match, Option, pipe, Predicate, Record, Result, Schema, type SchemaAST, String } from 'effect';

import { type AdapterEntry, BuiltInAdapterNameSchema, ExternalAdapterEntrySchema } from '#src/features/config/model/harness-config.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import { GitHubForgeOptionsSchema, GitHubIssuesOptionsSchema } from '#src/features/github/model/github-options.ts';
import { JiraConfigSchema } from '#src/features/jira/model/jira-config.ts';

/**
 * How long one call of an adapter may take when its entry gives no `timeoutMillis`.
 */
export const DEFAULT_ADAPTER_TIMEOUT = Duration.seconds(10);

/**
 * The name of the adapter the `Forge` port is answered by.
 */
export const FORGE_ADAPTER = 'forge';

/**
 * The name of the adapter the `Tracker` port is answered by.
 */
export const TRACKER_ADAPTER = 'tracker';

/**
 * An executable adapter of a loaded configuration: its name, the executable it runs (resolved against the folder of
 * the configuration that names it) and how long one call may take.
 */
export const ExternalAdapterSchema = Schema.TaggedStruct('External', {
  executable: Schema.String,
  name: Schema.String,
  timeout: Schema.Duration,
});

/**
 * An executable adapter of a loaded configuration.
 */
export type ExternalAdapter = typeof ExternalAdapterSchema.Type;

/**
 * One of the kit's own adapters, chosen in a loaded configuration for the contract its name gives: which one and its
 * options as written, which {@link checkedAdapters} has decoded once.
 */
export const BuiltInAdapterSchema = Schema.TaggedStruct('BuiltIn', {
  name: Schema.String,
  options: Schema.Json,
  use: BuiltInAdapterNameSchema,
});

/**
 * One of the kit's own adapters of a loaded configuration.
 */
export type BuiltInAdapter = typeof BuiltInAdapterSchema.Type;

/**
 * An adapter of a loaded configuration.
 */
export type ConfiguredAdapter = BuiltInAdapter | ExternalAdapter;

/**
 * Whether a written adapter names an executable.
 */
const isExternalEntry = Schema.is(ExternalAdapterEntrySchema);

/**
 * The adapters a configuration file names, with each executable path that starts with `.` resolved by the given
 * function against the file's folder.
 */
export const fileAdapters = (adapters: { readonly [Name in string]: AdapterEntry }, resolve: (executable: string) => string) => {
  return Array.map(Record.toEntries(adapters), ([name, entry]): ConfiguredAdapter => {
    if (!isExternalEntry(entry)) {
      return BuiltInAdapterSchema.make({
        name,
        options: entry.options,
        use: entry.use,
      });
    }

    return ExternalAdapterSchema.make({
      executable: pipe(entry.executable, String.startsWith('.')) ? resolve(entry.executable) : entry.executable,
      name,
      timeout: Option.match(Option.fromUndefinedOr(entry.timeoutMillis), {
        onNone: Function.constant(DEFAULT_ADAPTER_TIMEOUT),
        onSome: Duration.millis,
      }),
    });
  });
};

/**
 * How the options of the kit's own adapters are read: unknown keys are refused.
 */
const DECODE_OPTIONS: SchemaAST.ParseOptions = {
  onExcessProperty: 'error',
};

/**
 * Reads the written options of the GitHub forge.
 */
const decodeGitHubForgeOptions = Schema.decodeUnknownResult(GitHubForgeOptionsSchema, DECODE_OPTIONS);

/**
 * Reads the written options of the GitHub Issues tracker.
 */
const decodeGitHubIssuesOptions = Schema.decodeUnknownResult(GitHubIssuesOptionsSchema, DECODE_OPTIONS);

/**
 * Reads the written options of the Jira tracker.
 */
const decodeJiraOptions = Schema.decodeUnknownResult(JiraConfigSchema, DECODE_OPTIONS);

/**
 * The problem of options a decoder refused, if it did.
 */
const optionsProblem = <Success>(adapter: BuiltInAdapter, decoded: Result.Result<Success, Schema.SchemaError>) => {
  return Result.match(decoded, {
    onFailure: (error) => {
      return Option.some(`the options of the ${adapter.use} ${adapter.name} adapter do not decode (${error.message})`);
    },
    onSuccess: Function.constant(Option.none<string>()),
  });
};

/**
 * What is wrong with one of the kit's own adapters chosen as the forge, if anything.
 */
const forgeProblem = (adapter: BuiltInAdapter) => {
  return Match.value(adapter.use).pipe(
    Match.when('github', () => {
      return optionsProblem(adapter, decodeGitHubForgeOptions(adapter.options));
    }),
    Match.when('jira', (use) => {
      return Option.some(`the adapter ${adapter.name} uses ${use}, which is no forge; the forge may use github`);
    }),
    Match.exhaustive,
  );
};

/**
 * What is wrong with one of the kit's own adapters chosen as the tracker, if anything.
 */
const trackerProblem = (adapter: BuiltInAdapter) => {
  return Match.value(adapter.use).pipe(
    Match.when('github', () => {
      return optionsProblem(adapter, decodeGitHubIssuesOptions(adapter.options));
    }),
    Match.when('jira', () => {
      return optionsProblem(adapter, decodeJiraOptions(adapter.options));
    }),
    Match.exhaustive,
  );
};

/**
 * What is wrong with one of the kit's own adapters, if anything: it answers only the contract it is named after (the
 * `github` forge, the `github` or `jira` tracker) and its options must decode.
 */
export const builtInAdapterProblem = (adapter: BuiltInAdapter): Option.Option<string> => {
  return Match.value(adapter.name).pipe(
    Match.when(FORGE_ADAPTER, () => {
      return forgeProblem(adapter);
    }),
    Match.when(TRACKER_ADAPTER, () => {
      return trackerProblem(adapter);
    }),
    Match.orElse((name) => {
      return Option.some(`the adapter ${name} uses ${adapter.use}, but only the forge and the tracker may use one of the kit's own adapters; name an executable for it instead`);
    }),
  );
};

/**
 * The adapters of a configuration file once each of the kit's own is checked: fails with the configuration's failure
 * naming every problem.
 */
export const checkedAdapters = (file: ConfigFile, adapters: readonly ConfiguredAdapter[]) => {
  const problems = Array.flatMap(adapters, (adapter) => {
    return Match.value(adapter).pipe(
      Match.tag('External', () => {
        return Array.empty<string>();
      }),
      Match.tag('BuiltIn', (builtIn) => {
        return Option.toArray(builtInAdapterProblem(builtIn));
      }),
      Match.exhaustive,
    );
  });

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return Effect.fail(invalidConfig(HARNESS_KIT_TOOL, file, Array.join(problems, '; ')));
  }

  return Effect.succeed(adapters);
};

/**
 * Tells options written the same way apart from options written differently.
 */
const sameOptions = Schema.toEquivalence(Schema.Json);

/**
 * Whether an adapter runs the given executable with the same timeout.
 */
const sameExecutable = (central: ExternalAdapter, local: ConfiguredAdapter) => {
  if (!Predicate.isTagged(local, 'External')) {
    return false;
  }

  return central.executable === local.executable && Duration.equals(central.timeout, local.timeout);
};

/**
 * Whether an adapter is the given one of the kit's own with the same options.
 */
const sameBuiltIn = (central: BuiltInAdapter, local: ConfiguredAdapter) => {
  if (!Predicate.isTagged(local, 'BuiltIn')) {
    return false;
  }

  return central.use === local.use && sameOptions(central.options, local.options);
};

/**
 * Whether two adapters are the same: the same executable with the same timeout, or the same of the kit's own with the
 * same options.
 */
const sameAdapter = (central: ConfiguredAdapter, local: ConfiguredAdapter) => {
  return Match.value(central).pipe(
    Match.tag('External', (external) => {
      return sameExecutable(external, local);
    }),
    Match.tag('BuiltIn', (builtIn) => {
      return sameBuiltIn(builtIn, local);
    }),
    Match.exhaustive,
  );
};

/**
 * The adapters of a configuration that extends another: the extended configuration's, then the local ones with new
 * names. A local adapter with the name of an extended one must be the same adapter, since a different one could answer
 * the extended configuration's Policies otherwise.
 */
export const extendAdapters = (file: ConfigFile, adapters: { readonly central: readonly ConfiguredAdapter[]; readonly local: readonly ConfiguredAdapter[] }) => {
  const changed = Array.filterMap(adapters.local, (local) => {
    const central = Array.findFirst(adapters.central, (adapter) => {
      return adapter.name === local.name;
    });

    if (
      Option.exists(central, (adapter) => {
        return !sameAdapter(adapter, local);
      })
    ) {
      return Result.succeed(local.name);
    }

    return Result.failVoid;
  });

  if (Array.isReadonlyArrayNonEmpty(changed)) {
    return Effect.fail(invalidConfig(HARNESS_KIT_TOOL, file, `it changes the adapters ${Array.join(changed, ', ')} of the configuration it extends; name a new adapter instead`));
  }

  return Effect.succeed(
    Array.unionWith(adapters.central, adapters.local, (central, local) => {
      return central.name === local.name;
    }),
  );
};

/**
 * The adapters of a loaded configuration, as a service.
 */
export interface ConfigAdaptersPort {
  readonly adapters: readonly ConfiguredAdapter[];
}

/**
 * The adapters of the configuration a hook runs, for a Policy that calls one by its name, such as an external Policy
 * (`{ "use": "external", "options": { "adapter": "secrets-guard", … } }`).
 */
export class ConfigAdapters extends Context.Service<ConfigAdapters, ConfigAdaptersPort>()('@microeinhundert/harness-kit/features/config/model/config-adapters/ConfigAdapters') {}
