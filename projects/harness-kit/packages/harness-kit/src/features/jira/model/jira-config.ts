import { Effect, Schema } from 'effect';

import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The size of the batches Jira ranks issues in: its rank endpoint takes at most 50 issues a request.
 */
export const JIRA_RANK_BATCH = 50;

/**
 * The pattern of a Jira issue key, such as `T-12`: a project key of capitals and digits, a dash and a number.
 */
export const JIRA_KEY_PATTERN = '[A-Z][A-Z0-9]*-[0-9]+';

/**
 * How many pages `count` and `children` read at most before they refuse the query as too broad.
 */
export const JIRA_MAX_PAGES = 500;

/**
 * A dictionary of strings by name.
 */
const NamesSchema = Schema.Record(Schema.String, Schema.String);

/**
 * What counts as a write to Jira, as `capabilities` reports it: the names of MCP tools that write
 * (`mcp__atlassian__editJiraIssue`, or a name with `*` for any run of characters), and regular expressions of command
 * lines that write to Jira or create an issue in it.
 */
const JiraWritesSchema = Schema.Struct({
  cliPatterns: Schema.Array(RegExpTextSchema),
  createPatterns: Schema.Array(RegExpTextSchema),
  mcpTools: Schema.Array(Schema.String),
});

/**
 * The configuration of the Jira Cloud tracker. Nothing about a site, its boards or its people is built in:
 *
 * - `site`: the site's URL, such as `https://example.atlassian.net`.
 * - `credentials`: the names of the environment variables that hold the account's email address and its API token. The
 *   adapter reads them when it starts and sends them only in the `Authorization` header of its requests; a variable
 *   that is not set fails every call as a setup failure, before any request.
 * - `fields`: Jira field ids by the names the kit uses, such as `estimate` and `sprint` (`customfield_10016`);
 *   `projectFields` overrides them for one project.
 * - `linkTypes`: Jira link type names by the names a caller uses (`blocks` → `Blocks`); a name not listed is sent as
 *   given.
 * - `statuses`: Jira status names by the status words a caller uses (`review` → `In Review`, `Code Review`); a word not
 *   listed is a status name itself.
 * - `writes`: what counts as a write to Jira (`capabilities`).
 * - `keyPattern`, `maxPages` and `rankBatch`: Jira's own key pattern, page cap and rank batch unless given.
 */
export const JiraConfigSchema = Schema.Struct({
  credentials: Schema.Struct({
    emailVariable: Schema.NonEmptyString,
    tokenVariable: Schema.NonEmptyString,
  }),
  fields: NamesSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  keyPattern: RegExpTextSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(JIRA_KEY_PATTERN))),
  linkTypes: NamesSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  maxPages: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).pipe(Schema.withDecodingDefaultKey(Effect.succeed(JIRA_MAX_PAGES))),
  projectFields: Schema.Record(Schema.String, NamesSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  rankBatch: Schema.Int.check(
    Schema.isBetween({
      maximum: JIRA_RANK_BATCH,
      minimum: 1,
    }),
  ).pipe(Schema.withDecodingDefaultKey(Effect.succeed(JIRA_RANK_BATCH))),
  site: Schema.String.check(Schema.isPattern(/^https:\/\/[^/\s]+$/u)),
  statuses: Schema.Record(Schema.String, Schema.Array(Schema.String)).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  writes: JiraWritesSchema,
});

/**
 * The configuration of the Jira Cloud tracker, decoded.
 */
export type JiraConfig = typeof JiraConfigSchema.Type;

/**
 * The configuration of the Jira Cloud tracker as a configuration file writes it, defaults left out.
 */
export type JiraConfigInput = typeof JiraConfigSchema.Encoded;

/**
 * Reads the configuration of the Jira Cloud tracker, filling in the defaults.
 */
export const decodeJiraConfig = Schema.decodeUnknownEffect(JiraConfigSchema);
