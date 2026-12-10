import { Array, Config, Effect, Layer } from 'effect';
import { HttpClient } from 'effect/http';

import { issueUrl, type JiraConnection } from '#src/features/jira/api/jira-client.ts';
import { activeSprint, children, fields, whoami } from '#src/features/jira/lib/jira-board.ts';
import { getComments } from '#src/features/jira/lib/jira-comments.ts';
import { rank } from '#src/features/jira/lib/jira-rank.ts';
import { count, findRecent, getIssue, search } from '#src/features/jira/lib/jira-reads.ts';
import { createIssue, link, transition, update } from '#src/features/jira/lib/jira-writes.ts';
import { decodeJiraConfig, type JiraConfig, type JiraConfigInput } from '#src/features/jira/model/jira-config.ts';
import type { TRACKER_CAPABILITIES_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { Tracker, type TrackerCall, type TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';

/**
 * Every operation of `spec.md` §4 the Jira adapter answers.
 */
const JIRA_OPERATIONS = Array.map(['capabilities', 'get_issue', 'search', 'count', 'children', 'create_issue', 'find_recent', 'get_comments', 'update', 'transition', 'link', 'rank', 'active_sprint', 'fields', 'whoami'], (name) => {
  return OperationNameSchema.make(name);
});

/**
 * `capabilities`: the operations, the key pattern, the URL of an issue on the site, and the configured MCP tools and
 * command-line patterns that write to Jira.
 */
const capabilities = (config: JiraConfig): TrackerCall<typeof TRACKER_CAPABILITIES_OPERATION> => {
  return () => {
    return Effect.succeed({
      cliWritePatterns: config.writes.cliPatterns,
      createPatterns: config.writes.createPatterns,
      issueUrlTemplate: issueUrl(config, '{key}'),
      keyPattern: config.keyPattern,
      mcpWriteTools: config.writes.mcpTools,
      operations: JIRA_OPERATIONS,
    });
  };
};

/**
 * The Jira tracker on an HTTP client, with the given configuration and credentials.
 */
export const jiraTracker = (jira: JiraConnection): TrackerPort => {
  return {
    activeSprint: activeSprint(jira),
    capabilities: capabilities(jira.config),
    children: children(jira),
    count: count(jira),
    createIssue: createIssue(jira),
    fields: fields(jira),
    findRecent: findRecent(jira),
    getComments: getComments(jira),
    getIssue: getIssue(jira),
    link: link(jira),
    rank: rank(jira),
    search: search(jira),
    transition: transition(jira),
    update: update(jira),
    whoami: whoami(jira),
  };
};

/**
 * The credentials from the environment variables the configuration names: none when either is not set, so every call
 * fails as a setup failure, while a configuration source that cannot be read fails the layer with its `ConfigError`.
 */
const readCredentials = (config: JiraConfig) => {
  return Config.all([Config.String(config.credentials.emailVariable), Config.Redacted(config.credentials.tokenVariable)]).pipe(
    Config.map(([email, token]) => {
      return {
        email,
        token,
      };
    }),
    Config.option,
  );
};

/**
 * The Jira tracker for a decoded configuration, on the `HttpClient` of the context: fails with the `ConfigError` of an
 * environment it cannot read.
 */
const makeJiraTracker = Effect.fn('makeJiraTracker')(function* (config: JiraConfig) {
  const httpClient = yield* HttpClient.HttpClient;
  const credentials = yield* readCredentials(config);

  return Tracker.of(
    jiraTracker({
      client: httpClient,
      config,
      credentials,
    }),
  );
});

/**
 * The `Tracker` of a Jira Cloud site over the REST API, on the `HttpClient` the caller provides
 * (`FetchHttpClient.layer` on Node). The configuration is decoded with its defaults when the layer is built, which
 * fails with the `SchemaError` of one it cannot read, or with the `ConfigError` of an environment it cannot read; the
 * credentials are read from the environment variables it names and travel only in each request's `Authorization`
 * header, never on a command line.
 */
export const jiraTrackerLayer = (config: JiraConfigInput) => {
  return Layer.effect(Tracker, Effect.flatMap(decodeJiraConfig(config), makeJiraTracker));
};

/**
 * The `Tracker` of a Jira Cloud site for a configuration already decoded, such as the one a harness configuration
 * chooses, on the `HttpClient` the caller provides; it fails with the `ConfigError` of an environment it cannot read.
 */
export const decodedJiraTrackerLayer = (config: JiraConfig) => {
  return Layer.effect(Tracker, makeJiraTracker(config));
};
