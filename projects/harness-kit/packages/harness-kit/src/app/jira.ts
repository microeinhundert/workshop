// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

/**
 * `@microeinhundert/harness-kit/jira`: the Jira Cloud tracker. `jiraTrackerLayer(config)` provides the `Tracker` over
 * Jira's REST API on the `HttpClient` the caller provides; the configuration names the site, the environment variables
 * of the credentials, the field ids, link types, status words and what counts as a write. Rich text stays inside:
 * issues come with their description as Markdown, and Markdown goes back as rich text.
 */
export { jiraTrackerLayer } from '#src/features/jira/lib/jira-tracker.ts';

export { type AdfNode, AdfNodeSchema, adfToMarkdown } from '#src/features/jira/model/adf-markdown.ts';

export { JIRA_KEY_PATTERN, JIRA_MAX_PAGES, JIRA_RANK_BATCH, type JiraConfig, type JiraConfigInput, JiraConfigSchema } from '#src/features/jira/model/jira-config.ts';

export { type AdfDocument, markdownToAdf } from '#src/features/jira/model/markdown-adf.ts';
