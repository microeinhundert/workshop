import { Effect, Layer, Match, Option, Schema } from 'effect';
import { FetchHttpClient, HttpClient } from 'effect/http';

import type { BuiltInAdapter } from '#src/features/config/model/config-adapters.ts';
import { gitHubForge } from '#src/features/github/api/github-forge.ts';
import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { gitHubForgeConfig, GitHubForgeOptionsSchema, gitHubIssuesConfig, GitHubIssuesOptionsSchema } from '#src/features/github/model/github-options.ts';
import { decodedJiraTrackerLayer } from '#src/features/jira/lib/jira-tracker.ts';
import { JiraConfigSchema } from '#src/features/jira/model/jira-config.ts';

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
 * The kit's GitHub forge for the given options. `adapter-layers.ts` loads this module on demand.
 */
export const builtInForge = (adapter: BuiltInAdapter) => {
  return Layer.unwrap(
    Effect.map(decodeGitHubForgeOptions(adapter.options), (options) => {
      return gitHubForge(gitHubForgeConfig(options));
    }),
  );
};

/**
 * The kit's GitHub Issues tracker or its Jira tracker, on the HTTP client of the context, else on `fetch`.
 */
export const builtInTracker = (adapter: BuiltInAdapter) => {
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
