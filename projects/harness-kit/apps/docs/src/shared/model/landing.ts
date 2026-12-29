import { DOCS_ROUTE, type DocsBand, type DocsHighlight, type DocsInstall, type DocsLink, type ReadingPath } from '@microeinhundert/docs';

/**
 * What the landing page says harness-kit is, as its lead and its description.
 */
export const PITCH = "Rules for what your coding agent may do, written once in TypeScript. harness-kit answers Claude Code's hooks, refuses the calls that break the rules and tells the agent what to do instead.";

/**
 * The landing page's headline: what the kit changes for the person who adopts it.
 */
export const HEADLINE = 'Guardrails you configure, not write.';

/**
 * What sets the kit apart, below the opening: the introduction's reasons to use it, after the one the headline says.
 */
export const HIGHLIGHTS: readonly DocsHighlight[] = [
  {
    description: "Permission rules and the sandbox are Claude Code's own. You write them once, and `settings sync` puts them where Claude Code enforces them.",
    title: 'Native rules, written once',
  },
  {
    description: 'Every refusal says why and what to do instead, so the agent changes course instead of retrying.',
    title: 'Answers the agent can act on',
  },
  {
    description: 'Write a Policy in TypeScript beside the built-in ones, or an executable in any language that speaks a small JSON protocol.',
    title: 'Your own rules, in any language',
  },
  {
    description: "Each repository extends a team's central configuration. It can make rules stricter, never looser.",
    title: 'Shared configurations that only tighten',
  },
];

/**
 * What the band of the reasons says they are.
 */
export const HIGHLIGHTS_BAND: DocsBand = {
  lead: 'What it changes for the team that adopts it.',
  title: 'Why use it',
};

/**
 * What the demo's band says it shows.
 */
export const DEMO_BAND: DocsBand = {
  lead: 'A call the agent should not make, and the answer it gets back.',
  title: 'See it work',
};

/**
 * The command that installs the kit, and the guide to read first: the package
 * comes from the npm registry, so the command needs no configuration.
 */
export const INSTALL: DocsInstall = {
  command: 'npm install --save-dev @microeinhundert/harness-kit@2.0.0',
  guide: {
    label: 'Read the installation guide',
    to: `${DOCS_ROUTE}/getting-started/installation`,
  },
  title: 'Install',
};

/**
 * The two ways through the docs: setting the kit up, and learning how it decides.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'set-it-up',
    lead: 'Install harness-kit and see your first refused call.',
    pages: [
      {
        description: 'Add the package from npm and check that it runs.',
        title: 'Installation',
        to: `${DOCS_ROUTE}/getting-started/installation`,
      },
      {
        description: 'Write a first configuration, turn the hooks on and watch a call being refused.',
        title: 'Quick start',
        to: `${DOCS_ROUTE}/getting-started/quick-start`,
      },
      {
        description: 'Copy a tested configuration for a real task, such as stopping force-pushes with a permission rule.',
        title: 'Recipes',
        to: `${DOCS_ROUTE}/recipes`,
      },
    ],
    title: 'Set it up',
  },
  {
    anchor: 'learn-how-it-works',
    lead: 'How harness-kit decides what the agent may do.',
    pages: [
      {
        description: "From the agent's call to the answer it reads, and what happens when a Policy fails.",
        title: 'How a hook call is decided',
        to: `${DOCS_ROUTE}/concepts/how-a-hook-call-is-decided`,
      },
      {
        description: 'Policies, Decisions, the configuration, sessions and Stacks.',
        title: 'Concepts',
        to: `${DOCS_ROUTE}/concepts/policies-and-decisions`,
      },
      {
        description: 'Each guardrail by area: what it refuses and what the agent reads.',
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
    description: 'Write your own Policy, or an executable in any language that speaks the JSON protocol.',
    title: 'Extend',
    to: `${DOCS_ROUTE}/extend/custom-policy`,
  },
  {
    description: 'Connect GitHub or Jira, move over hand-written hooks, and test and debug a configuration.',
    title: 'Connect and operate',
    to: `${DOCS_ROUTE}/adapters/github`,
  },
  {
    description: 'Every command, configuration key, built-in Policy, preset and protocol message.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
