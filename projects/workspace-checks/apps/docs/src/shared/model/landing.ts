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
 * The two ways through the docs: setting it up on a repository, and fitting it to the repository's own rules.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'check-your-repository',
    lead: 'From the install to a check on every pull request.',
    pages: [
      {
        description: 'From an empty folder to a passing run, by way of one broken link.',
        title: 'Get started',
        to: `${DOCS_ROUTE}/getting-started`,
      },
      {
        description: 'Record the Violations you have and fail only on new ones.',
        title: 'Adopt it on an existing repository',
        to: `${DOCS_ROUTE}/baseline`,
      },
      {
        description: 'Fail a pull request that brings a new Violation.',
        title: 'Run it in CI',
        to: `${DOCS_ROUTE}/ci`,
      },
    ],
    title: 'Check your repository',
  },
  {
    anchor: 'make-it-yours',
    lead: 'Pick the Checks you need, and write the ones only you need.',
    pages: [
      {
        description: 'Look up a problem and find the Check that reports it, with an example of each.',
        title: 'Choose your Checks',
        to: `${DOCS_ROUTE}/built-in-checks`,
      },
      {
        description: 'Set options, ids and the fix your team follows.',
        title: 'Write the configuration',
        to: `${DOCS_ROUTE}/configuration`,
      },
      {
        description: 'Check a convention only your repository has, and test it.',
        title: 'Write your own Check',
        to: `${DOCS_ROUTE}/extending`,
      },
    ],
    title: 'Make it yours',
  },
];

/**
 * The other main ways into the docs, for a reader who knows what they need.
 */
export const MORE_LINKS: readonly DocsLink[] = [
  {
    description: 'Every command, the flags and what each exit code means.',
    title: 'The command line',
    to: `${DOCS_ROUTE}/command-line`,
  },
  {
    description: 'What each error means and how to clear it.',
    title: 'Troubleshooting',
    to: `${DOCS_ROUTE}/troubleshooting`,
  },
  {
    description: 'Every command, configuration key and built-in Check with its options.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
