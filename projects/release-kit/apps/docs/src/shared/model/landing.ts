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
  command: 'npm install --save-dev @microeinhundert/release-kit@0.4.1',
  guide: {
    label: 'Read the installation guide',
    to: `${DOCS_ROUTE}/getting-started/installation`,
  },
  title: 'Install',
};

/**
 * The two ways through the docs: making a first release, and learning how release-kit decides.
 */
export const READING_PATHS: readonly ReadingPath[] = [
  {
    anchor: 'make-a-first-release',
    lead: 'Install release-kit and release a package through a lane with approval.',
    pages: [
      {
        description: 'Add the package and check what your repository needs first.',
        title: 'Installation',
        to: `${DOCS_ROUTE}/getting-started/installation`,
      },
      {
        description: 'Write release.config.ts, add the release workflow, and approve the first version.',
        title: 'Your first release',
        to: `${DOCS_ROUTE}/getting-started/first-release`,
      },
      {
        description: 'Catch a change without a changeset before it is merged.',
        title: 'The pull request check',
        to: `${DOCS_ROUTE}/operate/pull-request-check`,
      },
    ],
    title: 'Make a first release',
  },
  {
    anchor: 'learn-how-it-works',
    lead: 'How release-kit decides what a run releases, and where it goes.',
    pages: [
      {
        description: 'Projects, targets and lanes, and how a release moves from one lane to the next.',
        title: 'Projects, targets and lanes',
        to: `${DOCS_ROUTE}/concepts/projects-targets-and-lanes`,
      },
      {
        description: 'Which lanes wait for a person, and how each kind of target carries the sign-off out.',
        title: 'Approval',
        to: `${DOCS_ROUTE}/concepts/approval`,
      },
      {
        description: 'Ship prereleases under one tag until the next stable release.',
        title: 'Prerelease trains',
        to: `${DOCS_ROUTE}/concepts/prerelease-trains`,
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
    description: 'Publish npm packages, deploy a GitHub Pages site and attach files to a release.',
    title: 'Targets',
    to: `${DOCS_ROUTE}/targets/npm`,
  },
  {
    description: 'Approve, reject, deploy and roll back, and keep the repository settings in line.',
    title: 'Operate',
    to: `${DOCS_ROUTE}/operate/approve-and-reject`,
  },
  {
    description: 'Every command, flag and configuration key.',
    title: 'API reference',
    to: `${DOCS_ROUTE}/reference/cli`,
  },
];
