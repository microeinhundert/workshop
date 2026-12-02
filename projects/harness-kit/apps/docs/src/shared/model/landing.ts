import type { DocsLink, ReadingPath } from '@microeinhundert/docs/shared/model/contribution.ts';
import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';

/**
 * What the landing page says harness-kit is, as its lead and its description.
 */
export const PITCH = 'Guardrails for coding agents: Claude Code hooks answered by one command line, configured in TypeScript, with Policies you can write yourself on Effect.';

/**
 * The two ways through the docs: setting the kit up, and learning how it decides.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'set-it-up',
    lead: 'Guardrails in your repository in a few minutes.',
    pages: [
      {
        description: 'Add the package from GitHub Packages and check that it runs.',
        title: 'Installation',
        to: `${DOCS_ROUTE}/getting-started/installation`,
      },
      {
        description: 'Write a first configuration and turn the hooks on.',
        title: 'Quick start',
        to: `${DOCS_ROUTE}/getting-started/quick-start`,
      },
      {
        description: 'Real-world guardrails, each with a tested configuration.',
        title: 'Recipes',
        to: `${DOCS_ROUTE}/recipes`,
      },
    ],
    title: 'Set it up',
  },
  {
    anchor: 'learn-how-it-works',
    lead: 'What happens between the agent and the hook.',
    pages: [
      {
        description: 'Events, merging, what the agent sees, failing closed.',
        title: 'How a hook call is decided',
        to: `${DOCS_ROUTE}/getting-started/how-a-hook-call-is-decided`,
      },
      {
        description: 'Policies, Decisions, the configuration, sessions and stacks.',
        title: 'Concepts',
        to: `${DOCS_ROUTE}/concepts/policies-and-decisions`,
      },
      {
        description: 'Every guardrail by area: what it guards against and its options.',
        title: 'Built-in Policies',
        to: `${DOCS_ROUTE}/policies`,
      },
    ],
    title: 'Learn how it works',
  },
];

/**
 * The other main ways into the docs, for a reader who knows what they need.
 */
export const MORE_LINKS: readonly DocsLink[] = [
  {
    description: 'Migrate hand-written hooks, write your own Policy, test and debug a configuration.',
    title: 'How-to guides',
    to: `${DOCS_ROUTE}/guides/migrating`,
  },
  {
    description: 'GitHub, Jira, and executables in any language over the JSON protocol.',
    title: 'Adapters',
    to: `${DOCS_ROUTE}/adapters/github`,
  },
  {
    description: 'The command line, the configuration, the protocol and the presets, generated from the code.',
    title: 'Reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
