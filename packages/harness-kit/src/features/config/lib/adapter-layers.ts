import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, Layer, Match, Option, Record, Schema } from 'effect';
import { FetchHttpClient, HttpClient } from 'effect/http';
import type { ChildProcessSpawner } from 'effect/process';

import { type BuiltInAdapter, ConfigAdapters, type ConfiguredAdapter, FORGE_ADAPTER, TRACKER_ADAPTER } from '#src/features/config/model/config-adapters.ts';
import { externalForge } from '#src/features/forge/api/external-forge.ts';
import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { gitHubForgeConfig, GitHubForgeOptionsSchema, gitHubIssuesConfig, GitHubIssuesOptionsSchema } from '#src/features/github/model/github-options.ts';
import { decodedJiraTrackerLayer } from '#src/features/jira/lib/jira-tracker.ts';
import { JiraConfigSchema } from '#src/features/jira/model/jira-config.ts';
import { externalTracker } from '#src/features/tracker/api/external-tracker.ts';
import { Tracker, type TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { callFailureFields, ExternalSetupFailed, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';

/**
 * The protocol operation each method of the `Forge` port calls.
 */
const FORGE_OPERATIONS = LookupTable.make<keyof ForgePort, string>({
  capabilities: 'capabilities',
  classifyCommand: 'classify_command',
  compare: 'compare',
  prCommits: 'pr_commits',
  prFiles: 'pr_files',
  prGet: 'pr_get',
  prList: 'pr_list',
  prThreads: 'pr_threads',
  repoGet: 'repo_get',
  whoami: 'whoami',
});

/**
 * The protocol operation each method of the `Tracker` port calls.
 */
const TRACKER_OPERATIONS = LookupTable.make<keyof TrackerPort, string>({
  activeSprint: 'active_sprint',
  capabilities: 'capabilities',
  children: 'children',
  count: 'count',
  createIssue: 'create_issue',
  fields: 'fields',
  findRecent: 'find_recent',
  getIssue: 'get_issue',
  link: 'link',
  rank: 'rank',
  search: 'search',
  transition: 'transition',
  update: 'update',
  whoami: 'whoami',
});

/**
 * A port whose every call fails with `ExternalSetupFailed` and the given problem, for an adapter that is not configured
 * or cannot be built: a Policy that reads it fails by its fail mode, naming the problem.
 */
const unavailablePort = <Method extends string>(operations: { readonly [Name in Method]: string }, adapter: string, problem: string) => {
  return Record.map(operations, (operation) => {
    return () => {
      return Effect.fail(ExternalSetupFailed.make(callFailureFields(adapter, operation, `setup failed: ${problem}`)));
    };
  });
};

/**
 * The `Forge` whose every call fails with the given problem.
 */
const unavailableForge = (problem: string) => {
  return Layer.succeed(Forge, Forge.of(unavailablePort(FORGE_OPERATIONS.entries, FORGE_ADAPTER, problem)));
};

/**
 * The `Tracker` whose every call fails with the given problem.
 */
const unavailableTracker = (problem: string) => {
  return Layer.succeed(Tracker, Tracker.of(unavailablePort(TRACKER_OPERATIONS.entries, TRACKER_ADAPTER, problem)));
};

/**
 * The problem of a contract the configuration names no adapter for.
 */
const unconfigured = (contract: string) => {
  return `no ${contract} is configured; name one as \`adapters.${contract}\` in the harness configuration`;
};

/**
 * The problem of an adapter whose layer could not be built.
 */
const unbuilt = (contract: string, error: { readonly message: string }) => {
  return `the ${contract} adapter cannot be built: ${error.message}`;
};

/**
 * The configured adapter of the given name.
 */
const adapterNamed = (adapters: readonly ConfiguredAdapter[], name: string) => {
  return Array.findFirst(adapters, (adapter) => {
    return adapter.name === name;
  });
};

/**
 * Reads the options of the GitHub forge, which the configuration's loading has checked already.
 */
const decodeGitHubForgeOptions = Schema.decodeUnknownEffect(GitHubForgeOptionsSchema);

/**
 * Reads the options of the GitHub Issues tracker, which the configuration's loading has checked already.
 */
const decodeGitHubIssuesOptions = Schema.decodeUnknownEffect(GitHubIssuesOptionsSchema);

/**
 * Reads the options of the Jira tracker, which the configuration's loading has checked already.
 */
const decodeJiraOptions = Schema.decodeUnknownEffect(JiraConfigSchema);

/**
 * The HTTP client of the context, else one on `fetch`, as a layer.
 */
const httpClientLayer = HttpClient.HttpClient.pipe(
  Effect.serviceOption,
  Effect.map((client) => {
    return Option.match(client, {
      onNone: () => {
        return FetchHttpClient.layer;
      },
      onSome: (found) => {
        return Layer.succeed(HttpClient.HttpClient, found);
      },
    });
  }),
  Layer.unwrap,
);

/**
 * The kit's GitHub forge for the given options.
 */
const builtInForge = (adapter: BuiltInAdapter) => {
  return Layer.unwrap(
    Effect.map(decodeGitHubForgeOptions(adapter.options), (options) => {
      return gitHubForge(gitHubForgeConfig(options));
    }),
  );
};

/**
 * The kit's GitHub Issues tracker or its Jira tracker, on the HTTP client of the context, else on `fetch`.
 */
const builtInTracker = (adapter: BuiltInAdapter) => {
  return Match.value(adapter.use).pipe(
    Match.when('github', () => {
      return Layer.unwrap(
        Effect.map(decodeGitHubIssuesOptions(adapter.options), (options) => {
          return gitHubIssues(gitHubIssuesConfig(options));
        }),
      );
    }),
    Match.when('jira', () => {
      return Layer.unwrap(Effect.map(decodeJiraOptions(adapter.options), decodedJiraTrackerLayer)).pipe(Layer.provide(httpClientLayer));
    }),
    Match.exhaustive,
  );
};

/**
 * The `Forge` the configuration chooses as its `forge` adapter: an executable of the protocol (`{ executable,
 * timeoutMillis }`) or the kit's GitHub forge (`{ use: 'github', options }`). Without one, every call fails with
 * `ExternalSetupFailed`, naming the missing adapter. It needs a process spawner.
 */
export const forgeLayer = (adapters: readonly ConfiguredAdapter[]): Layer.Layer<Forge, never, ChildProcessSpawner.ChildProcessSpawner> => {
  return Option.match(adapterNamed(adapters, FORGE_ADAPTER), {
    onNone: () => {
      return unavailableForge(unconfigured(FORGE_ADAPTER));
    },
    onSome: (adapter) => {
      const chosen = Match.value(adapter).pipe(Match.tag('External', externalForge), Match.tag('BuiltIn', builtInForge), Match.exhaustive);

      return Layer.catchTag(chosen, 'SchemaError', (error) => {
        return unavailableForge(unbuilt(FORGE_ADAPTER, error));
      });
    },
  });
};

/**
 * The `Tracker` the configuration chooses as its `tracker` adapter: an executable of the protocol (`{ executable,
 * timeoutMillis }`), the kit's GitHub Issues tracker (`{ use: 'github', options }`) or its Jira tracker (`{ use: 'jira',
 * options }`). Without one, or with a Jira tracker whose environment cannot be read, every call fails with
 * `ExternalSetupFailed`, naming the problem. It needs a process spawner; the Jira tracker runs on the `HttpClient` of
 * the context, else on `fetch`.
 */
export const trackerLayer = (adapters: readonly ConfiguredAdapter[]): Layer.Layer<Tracker, never, ChildProcessSpawner.ChildProcessSpawner> => {
  return Option.match(adapterNamed(adapters, TRACKER_ADAPTER), {
    onNone: () => {
      return unavailableTracker(unconfigured(TRACKER_ADAPTER));
    },
    onSome: (adapter) => {
      const chosen = Match.value(adapter).pipe(Match.tag('External', externalTracker), Match.tag('BuiltIn', builtInTracker), Match.exhaustive);

      return Layer.catchTag(chosen, ['ConfigError', 'SchemaError'], (error) => {
        return unavailableTracker(unbuilt(TRACKER_ADAPTER, error));
      });
    },
  });
};

/**
 * What the Policies may do through the adapters: everything (a hook), or only read (`harness-kit explain`, which must
 * change nothing).
 */
export type AdapterAccess = 'read-only' | 'read-write';

/**
 * A refusal of the tracker operation of the given method, for a Policy run by `harness-kit explain`.
 */
const refusedWrite = (method: keyof TrackerPort) => {
  return () => {
    return Effect.fail(ExternalUnsupported.make(callFailureFields(TRACKER_ADAPTER, LookupTable.get(TRACKER_OPERATIONS, method), 'unsupported: harness-kit explain runs no operation that changes the tracker')));
  };
};

/**
 * The given tracker with every operation that changes it refused as unsupported, so a Policy run by `harness-kit
 * explain` can read the tracker but never write to it. The forge has no operation that writes.
 */
const readOnlyTracker = (port: TrackerPort): TrackerPort => {
  return {
    ...port,
    createIssue: refusedWrite('createIssue'),
    link: refusedWrite('link'),
    rank: refusedWrite('rank'),
    transition: refusedWrite('transition'),
    update: refusedWrite('update'),
  };
};

/**
 * The `Tracker` of the configured adapters with the given access.
 */
const accessibleTracker = (adapters: readonly ConfiguredAdapter[], access: AdapterAccess) => {
  return Match.value(access).pipe(
    Match.when('read-write', () => {
      return trackerLayer(adapters);
    }),
    Match.when('read-only', () => {
      return Layer.effect(Tracker, Effect.map(Effect.service(Tracker), readOnlyTracker)).pipe(Layer.provide(trackerLayer(adapters)));
    }),
    Match.exhaustive,
  );
};

/**
 * The services the configured adapters give a configuration's Policies: the `Forge` and the `Tracker` its `forge` and
 * `tracker` adapters answer ({@link forgeLayer}, {@link trackerLayer}), and the adapters themselves (`ConfigAdapters`);
 * with `read-only` access, the tracker refuses every operation that changes it.
 */
export const adapterLayer = (adapters: readonly ConfiguredAdapter[], access: AdapterAccess = 'read-write') => {
  return Layer.mergeAll(
    forgeLayer(adapters),
    accessibleTracker(adapters, access),
    Layer.succeed(
      ConfigAdapters,
      ConfigAdapters.of({
        adapters,
      }),
    ),
  );
};
