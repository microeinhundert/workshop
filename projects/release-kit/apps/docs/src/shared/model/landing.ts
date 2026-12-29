import { DOCS_ROUTE, type DocsBand, type DocsHighlight, type DocsInstall, type DocsLink, type ReadingPath } from '@microeinhundert/docs';

/**
 * What the landing page says release-kit is, as its lead and its description.
 */
export const PITCH = 'One release.config.ts says what a repository ships and where. release-kit versions it with Changesets, publishes it from GitHub Actions, and moves each lane only as far as its approval allows.';

/**
 * The landing page's headline: what release-kit changes for the person who adopts it.
 */
export const HEADLINE = 'Releases you declare, not script.';

/**
 * What sets release-kit apart, below the opening.
 */
export const HIGHLIGHTS: readonly DocsHighlight[] = [
  {
    description: 'Every run plans from what GitHub and npm already record: tags, releases, dist-tags and Deployments. Rerun any job and it ends where an uncut run ends.',
    title: 'No state of its own',
  },
  {
    description: 'A lane that asks for approval waits for a person. On npm that is the two-factor approval of a staged publish; a rejected version is never staged again.',
    title: 'Approval belongs to the lane',
  },
  {
    description: 'A release is built once. Promotion and rollback point a lane at a release that already exists, so a lane gets exactly what the previous one ran.',
    title: 'Built once, deployed anywhere',
  },
  {
    description: 'A pull request check names each change that would ship nothing, before it is merged.',
    title: 'Missing changesets caught early',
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
  lead: 'One version on its way from the merged pull request to the people who install it.',
  title: 'See it work',
};

/**
 * The command that installs release-kit, and the guide to read first.
 */
export const INSTALL: DocsInstall = {
  command: 'npm install --save-dev --save-exact @microeinhundert/release-kit@0.4.1',
  guide: {
    label: 'Read the getting started guide',
    to: `${DOCS_ROUTE}/getting-started`,
  },
  title: 'Install',
};

/**
 * The two ways through the docs: making a first release, and choosing what ships and where it goes.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'make-a-first-release',
    lead: 'From an empty folder to a version your users can install.',
    pages: [
      {
        description: 'Set release-kit up on your machine and see its check pass. No account needed.',
        title: 'Get started',
        to: `${DOCS_ROUTE}/getting-started`,
      },
      {
        description: 'Connect GitHub and npm, merge the release pull request, and approve the version.',
        title: 'Your first release',
        to: `${DOCS_ROUTE}/getting-started/first-release`,
      },
      {
        description: 'Catch a change without a changeset before it is merged.',
        title: 'Check every pull request',
        to: `${DOCS_ROUTE}/operate/pull-request-check`,
      },
    ],
    title: 'Make a first release',
  },
  {
    anchor: 'choose-what-you-ship',
    lead: 'One Project can ship any of these, and send versions to testers first.',
    pages: [
      {
        description: 'Publish a workspace, and say which changes count.',
        title: 'npm packages',
        to: `${DOCS_ROUTE}/targets/npm`,
      },
      {
        description: 'Release a website in versions you can go back to.',
        title: 'GitHub Pages sites',
        to: `${DOCS_ROUTE}/targets/pages`,
      },
      {
        description: 'Attach archives and programs to a GitHub Release.',
        title: 'Files',
        to: `${DOCS_ROUTE}/targets/files`,
      },
      {
        description: 'Test a version before everybody gets it.',
        title: 'Use several lanes',
        to: `${DOCS_ROUTE}/concepts/lanes`,
      },
    ],
    title: 'Choose what you ship',
  },
];

/**
 * The other main ways into the docs, for a reader who knows what they need.
 */
export const MORE_LINKS: readonly DocsLink[] = [
  {
    description: 'Point a lane at an earlier version, without building it again.',
    title: 'Deploy and roll back',
    to: `${DOCS_ROUTE}/operate/deploy-and-roll-back`,
  },
  {
    description: 'What each message means and how to clear it.',
    title: 'Troubleshooting',
    to: `${DOCS_ROUTE}/troubleshooting`,
  },
  {
    description: 'Every command, flag and configuration key.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
