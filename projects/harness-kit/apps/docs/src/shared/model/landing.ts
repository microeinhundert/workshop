import type { DocsHighlight, DocsInstall, DocsLink, ReadingPath } from '@microeinhundert/docs/shared/model/contribution.ts';
import { DOCS_ROUTE } from '@microeinhundert/docs/shared/model/site-paths.ts';

/**
 * What the landing page says harness-kit is, as its lead and its description.
 */
export const PITCH = 'Guardrails for coding agents: Claude Code hooks answered by one command line, configured in TypeScript, with Policies you can write yourself on Effect.';

/**
 * The landing page's headline: what the kit changes for the person who adopts it.
 */
export const HEADLINE = 'Guardrails you configure, not write.';

/**
 * What sets the kit apart, below the opening: the introduction's reasons to use it, after the one the headline says.
 */
export const HIGHLIGHTS: readonly DocsHighlight[] = [
  {
    description: 'A Policy that crashes or times out follows its fail mode. The hook never exits in a way that lets a call through by accident.',
    title: 'A hook that fails closed',
  },
  {
    description: 'Every refusal carries a reason and the fix that clears it, so the agent corrects course instead of retrying.',
    title: 'Answers the agent can act on',
  },
  {
    description: 'Write a Policy in TypeScript beside the built-in ones, or an executable in any language over a small JSON protocol.',
    title: 'Your own rules, in any language',
  },
  {
    description: "A team's central configuration is extended by each repository, which may make rules stricter, never looser.",
    title: 'Shared configurations that only tighten',
  },
];

/**
 * The command that installs the kit, and the guide to read first: the package comes from GitHub Packages, which npm
 * reaches only once `.npmrc` points the scope there.
 */
export const INSTALL: DocsInstall = {
  command: 'npm install --save-dev @microeinhundert/harness-kit',
  guide: {
    label: 'Point npm at GitHub Packages first',
    to: `${DOCS_ROUTE}/getting-started/installation`,
  },
};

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
        to: `${DOCS_ROUTE}/concepts/how-a-hook-call-is-decided`,
      },
      {
        description: 'Policies, Decisions, the configuration, sessions and stacks.',
        title: 'Concepts',
        to: `${DOCS_ROUTE}/concepts/policies-and-decisions`,
      },
      {
        description: 'Every guardrail by area: what it guards against and what the agent reads.',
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
    description: 'Write your own Policy, or an executable in any language over the JSON protocol.',
    title: 'Extend',
    to: `${DOCS_ROUTE}/extend/custom-policy`,
  },
  {
    description: 'Connect GitHub or Jira, migrate hand-written hooks, test and debug a configuration.',
    title: 'Connect and operate',
    to: `${DOCS_ROUTE}/adapters/github`,
  },
  {
    description: 'Every command, configuration key, built-in Policy, preset and protocol message, generated from the code.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
