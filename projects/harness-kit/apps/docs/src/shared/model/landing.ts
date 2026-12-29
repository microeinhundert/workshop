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
    label: 'Follow the quick start',
    to: `${DOCS_ROUTE}/getting-started/quick-start`,
  },
  title: 'Install',
};

/**
 * The two ways through the docs: setting the kit up, and making it a team's own.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'set-it-up',
    lead: 'From an empty folder to an agent that keeps to your rules.',
    pages: [
      {
        description: 'Install harness-kit, write a first configuration and watch a call being refused.',
        title: 'Quick start',
        to: `${DOCS_ROUTE}/getting-started/quick-start`,
      },
      {
        description: 'Look up what you want to prevent, and find the guard that does it.',
        title: 'Choose your Policies',
        to: `${DOCS_ROUTE}/policies`,
      },
      {
        description: 'Copy one that formats, lints, tests and protects your secrets, and trim it.',
        title: 'A complete configuration',
        to: `${DOCS_ROUTE}/configuration/complete`,
      },
    ],
    title: 'Set it up',
  },
  {
    anchor: 'make-it-your-own',
    lead: 'Rules only your team has, in one repository or in all of them.',
    pages: [
      {
        description: 'Refuse a call or add a note with a few lines of TypeScript.',
        title: 'Write your own Policy',
        to: `${DOCS_ROUTE}/extend/custom-policy`,
      },
      {
        description: 'Keep the rules in one place, and let each repository tighten them.',
        title: 'Share a configuration',
        to: `${DOCS_ROUTE}/configuration/share`,
      },
      {
        description: "From the agent's call to the answer it reads, and what happens when something breaks.",
        title: 'How a hook call is decided',
        to: `${DOCS_ROUTE}/extend/how-a-hook-call-is-decided`,
      },
    ],
    title: 'Make it your own',
  },
];

/**
 * The other main ways into the docs, for a reader who knows what they need.
 */
export const MORE_LINKS: readonly DocsLink[] = [
  {
    description: 'Check pull requests and issues when the agent hands off its work.',
    title: 'Connect GitHub or Jira',
    to: `${DOCS_ROUTE}/adapters/github`,
  },
  {
    description: 'Look up a message you got, and what clears it.',
    title: 'Troubleshooting',
    to: `${DOCS_ROUTE}/troubleshooting`,
  },
  {
    description: 'Every command, configuration key, built-in Policy, preset and protocol message.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
