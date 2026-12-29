import { DOCS_ROUTE, type DocsBand, type DocsHighlight, type DocsInstall, type DocsLink, type ReadingPath } from '@microeinhundert/docs';

/**
 * What the landing page says workspace-checks is, as its lead and its description.
 */
export const PITCH =
  "One workspace-checks.config.ts says where each workspace may sit, what it is called and where a project's name may appear. workspace-checks checks the whole repository against it, and a baseline lets you adopt it on a repository with history.";

/**
 * The landing page's headline: what workspace-checks changes for the person who adopts it.
 */
export const HEADLINE = 'Your monorepo, held to its own shape.';

/**
 * What sets workspace-checks apart, below the opening.
 */
export const HIGHLIGHTS: readonly DocsHighlight[] = [
  {
    description: 'The baseline records the Violations you have today, so the check passes at once and fails only on what a pull request adds.',
    title: 'Adopt it on day one',
  },
  {
    description: 'A fixed Violation fails the check until its entry leaves the baseline, so the record only ever gets shorter.',
    title: 'The baseline only shrinks',
  },
  {
    description: 'An unknown key or option fails the configuration, and nothing runs that no entry names.',
    title: 'A typo never turns a Check off',
  },
  {
    description: 'Build a Check of your own with checkConstructor, place it beside the built-in ones and test it over a temporary repository.',
    title: 'Your conventions, checked the same way',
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
  lead: 'A repository with a history, and a pull request that adds to it.',
  title: 'See it work',
};

/**
 * The command that installs workspace-checks, and the guide to read first.
 */
export const INSTALL: DocsInstall = {
  command: 'npm install --save-dev @microeinhundert/workspace-checks@0.2.2',
  guide: {
    label: 'Read the getting started guide',
    to: `${DOCS_ROUTE}/getting-started`,
  },
  title: 'Install',
};

/**
 * The two ways through the docs: setting it up on a repository, and learning how it decides.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'check-your-repository',
    lead: 'Install workspace-checks, describe your repository and run the check in CI.',
    pages: [
      {
        description: 'Write a first configuration, record the baseline and add the check to CI.',
        title: 'Get started',
        to: `${DOCS_ROUTE}/getting-started`,
      },
      {
        description: 'What each of the twelve built-in Checks reports, and the options it takes.',
        title: 'The built-in Checks',
        to: `${DOCS_ROUTE}/built-in-checks`,
      },
      {
        description: 'Every command, the flags they share and what each exit code means.',
        title: 'The command line',
        to: `${DOCS_ROUTE}/command-line`,
      },
    ],
    title: 'Check your repository',
  },
  {
    anchor: 'learn-how-it-works',
    lead: 'How the configuration places Checks, and how the baseline decides what fails.',
    pages: [
      {
        description: 'Entries, the description of your repository and extending a central configuration.',
        title: 'The configuration',
        to: `${DOCS_ROUTE}/configuration`,
      },
      {
        description: 'Violations, their subjects, and when a stale entry fails the check.',
        title: 'The baseline',
        to: `${DOCS_ROUTE}/baseline`,
      },
      {
        description: 'Build a constructor with checkConstructor and test it.',
        title: 'Writing your own Checks',
        to: `${DOCS_ROUTE}/extending`,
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
    description: 'What carries over from the harness kit, and what differs on purpose.',
    title: 'Coming from the harness kit',
    to: `${DOCS_ROUTE}/differences`,
  },
  {
    description: 'Every command, configuration key and built-in Check with its options.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
