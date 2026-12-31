import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';
import { defineConfig } from '@microeinhundert/workspace-checks';

/**
 * The repository's workspace-checks configuration: the layout of its monorepo of projects, the naming rule,
 * the files every project holds, the glossary map, the name lists (the consumption points, each with its reason, the
 * retired names and the repository's name with its places) and the Checks that run: the built-in ones by their
 * entries and this repository's own Checks of `@microeinhundert/repository-checks`, placed as Checks written in code.
 * The text checks leave this file and the baseline out, since they name the projects and the retired names by design.
 */
export default defineConfig({
  checks: [
    {
      id: 'location',
      use: 'location',
    },
    {
      id: 'nesting',
      use: 'nesting',
    },
    {
      id: 'name',
      use: 'name',
    },
    {
      id: 'entry-module',
      use: 'entry-module',
    },
    {
      id: 'dependency',
      use: 'dependency',
    },
    {
      id: 'mention',
      use: 'mention',
    },
    {
      id: 'retired-name',
      use: 'retired-name',
    },
    {
      id: 'repository-name',
      use: 'repository-name',
    },
    {
      id: 'project-files',
      use: 'project-files',
    },
    {
      id: 'broken-link',
      options: {
        extensions: ['.md', '.mdx'],
        repositoryUrls: ['https://github.com/microeinhundert/workshop/blob/main', 'https://github.com/microeinhundert/workshop/tree/main'],
        skillsLock: {
          file: 'skills-lock.json',
          folder: '.agents/skills',
        },
      },
      use: 'broken-link',
    },
    {
      id: 'mcp-parity',
      use: 'mcp-parity',
    },
    {
      id: 'vite-plus-pins',
      use: 'vite-plus-pins',
    },
    {
      id: 'unused-exports',
      options: {
        roots: [
          'apps/docs/src/app/http',
          'apps/docs/src/app/root.tsx',
          'apps/docs/src/app/routes.ts',
          'apps/docs/src/app/vite/generated-pages-setup.ts',
          'apps/docs/src/pages',
          'projects/harness-kit/apps/docs/src/app/contribution.ts',
          // Lint plugins: Oxlint loads the default export by the path its package's `vite.config.ts` names.
          'projects/harness-kit/packages/harness-kit/tooling/lint/harness-kit-plugin.ts',
          // Programs the pages embed: a reader imports what they export.
          'projects/perihelion/apps/docs/examples/client',
          'projects/perihelion/apps/docs/src/app/contribution.ts',
          'projects/perihelion/apps/launcher/src/app/entry.server.tsx',
          'projects/perihelion/apps/launcher/src/app/http',
          'projects/perihelion/apps/launcher/src/app/root.tsx',
          'projects/perihelion/apps/launcher/src/app/routes.ts',
          'projects/perihelion/apps/launcher/src/pages/launcher-page/launcher-page.tsx',
          'projects/release-kit/apps/docs/src/app/contribution.ts',
          'projects/release-kit/packages/release-kit/tooling/lint/release-kit-plugin.ts',
          'projects/workspace-checks/apps/docs/src/app/contribution.ts',
        ],
      },
      use: 'unused-exports',
    },
    ...REPOSITORY_CHECKS,
  ],
  layout: {
    projects: {
      folder: 'projects',
      globs: ['apps/*', 'packages/*'],
    },
    shared: ['apps/*', 'packages/*'],
  },
  names: {
    consumptionPoints: [
      {
        file: '.changeset/',
        projects: ['harness-kit', 'owner-dashboard', 'perihelion', 'release-kit', 'workspace-checks'],
        reason: 'The pending changesets name the published packages they bump, as the release tool reads them, and those of the docs site the projects whose docs they change.',
      },
      {
        file: '.claude/settings.json',
        projects: ['harness-kit'],
        reason: "The generated hook settings run the harness kit's bin, which the root consumes for its own hooks.",
      },
      {
        file: '.codex/config.toml',
        projects: ['perihelion'],
        reason: "The Sentry server's address of the one project it may read, which is all of the organisation an agent sees.",
      },
      {
        file: '.github/workflows/docs.yml',
        projects: ['release-kit'],
        reason: "The docs release's thin workflow: it calls release-kit's reusable workflow and builds release-kit's command line before each job.",
      },
      {
        file: '.github/workflows/harness-kit-release.yml',
        projects: ['harness-kit', 'release-kit'],
        reason: "harness-kit's release workflow, named after the project; it calls release-kit's reusable workflow with harness-kit's release configuration and builds release-kit's command line before each job.",
      },
      {
        file: '.github/workflows/release-kit-check.yml',
        projects: ['release-kit'],
        reason: "release-kit's repository-wide pull request check, named after the project.",
      },
      {
        file: '.github/workflows/release-kit-release.yml',
        projects: ['release-kit'],
        reason: "release-kit's own thin release workflow, named after the project; it names release-kit's release.config.ts and builds the workspace before the reusable workflow runs it.",
      },
      {
        file: '.github/workflows/release-kit.yml',
        projects: ['release-kit'],
        reason: "release-kit's reusable release workflow, named after the project; it reads release-kit's version from the package's manifest at its own ref.",
      },
      {
        file: '.github/workflows/workspace-checks-release.yml',
        projects: ['release-kit', 'workspace-checks'],
        reason: "workspace-checks' release workflow, named after the project; it calls release-kit's reusable workflow with workspace-checks' release configuration and builds release-kit's command line before each job.",
      },
      {
        file: '.mcp.json',
        projects: ['perihelion'],
        reason: "The Sentry server's address of the one project it may read, which is all of the organisation an agent sees.",
      },
      {
        file: 'AGENTS.md',
        projects: ['owner-dashboard'],
        reason: "Every session stores what it changes on the owner's Dashboard, by the project's own instructions.",
      },
      {
        file: 'docs/agents/repository-structure.md',
        projects: ['workspace-checks'],
        reason: 'The agent instructions link the package that checks the boundary rule.',
      },
      {
        file: 'apps/docs/AGENTS.md',
        projects: ['release-kit'],
        reason: 'The docs shell is released by release-kit: its agent instructions name the tool and its setup command where they say how the site is released.',
      },
      {
        file: 'apps/docs/CHANGELOG.md',
        projects: ['harness-kit', 'owner-dashboard', 'perihelion', 'release-kit', 'workspace-checks'],
        reason: "The release tool writes the docs site's changelog: it names each package the site follows with the release it was built after, and carries the notes of the site's changesets, which name the packages whose docs they change.",
      },
      {
        file: 'apps/docs/release.config.ts',
        projects: ['harness-kit', 'owner-dashboard', 'perihelion', 'release-kit', 'workspace-checks'],
        reason: "The docs release's configuration, read by release-kit: its Pages target follows the packages the site documents and bundles the workspaces whose stories the site shows, by their package names.",
      },
      {
        file: 'docs/conventions/releases.md',
        projects: ['release-kit'],
        reason: 'The convention every published package follows names the tool that releases them, the check to run and its skill for running a release.',
      },
      {
        file: 'GLOSSARY-MAP.md',
        projects: ['harness-kit', 'owner-dashboard', 'perihelion', 'release-kit', 'workspace-checks'],
        reason: 'The glossary map is the one index of the contexts, one per project.',
      },
      {
        file: 'GLOSSARY.md',
        projects: ['release-kit'],
        reason: "The repository's glossary warns that release-kit's Project is not a project of this repository, the one term both contexts define.",
      },
      {
        file: 'harness.config.ts',
        projects: ['harness-kit', 'perihelion', 'release-kit'],
        reason:
          "The root's harness configuration imports the harness kit and names its paths, formats Perihelion's native sources after an edit and checks them at a stop with that project's own commands, and runs release-kit's changeset check at a stop; a person edits it (the deny rules the kit's settings sync writes).",
      },
      {
        file: 'package-lock.json',
        projects: ['harness-kit', 'owner-dashboard', 'perihelion', 'release-kit', 'workspace-checks'],
        reason: 'The lockfile names every workspace.',
      },
      {
        file: 'package.json',
        projects: ['harness-kit', 'workspace-checks'],
        reason: "The root's dependencies on the harness kit and workspace-checks, and its settings:check and workspace:check scripts, which run their bins from source.",
      },
      {
        file: 'packages/repository-checks/',
        projects: ['workspace-checks'],
        reason: "The repository's own Checks are built on workspace-checks' library: its dependency entry, imports, the scripts that build the kit first, and the README and descriptions that say so.",
      },
      {
        file: 'projects/harness-kit/AGENTS.md',
        projects: ['release-kit'],
        reason: 'harness-kit is released by release-kit: the doc names the tool, its commands and its reusable workflow where it says how the kit is released.',
      },
      {
        file: 'projects/harness-kit/packages/harness-kit/',
        projects: ['release-kit'],
        reason:
          "harness-kit is released by release-kit: its release configuration imports release-kit's defineConfig, its manifest holds the devDependency, its lint runs after release-kit's build, and its agent instructions name the tool where they say how the kit is released.",
      },
      {
        file: 'projects/harness-kit/packages/harness-kit/tests/helpers/repository-guarded-paths.ts',
        projects: ['release-kit', 'workspace-checks'],
        reason: "The fixture of the suites that run the repository's own harness configuration: a path for each place its `merge-target` Policy guards, release-kit and workspace-checks among them, and the paths near one.",
      },
      {
        file: 'projects/workspace-checks/packages/workspace-checks/',
        projects: ['release-kit'],
        reason:
          "workspace-checks is released by release-kit: its release configuration imports release-kit's defineConfig, its manifest holds the devDependency and the scripts that build it, its lint runs after release-kit's build, and its agent instructions name the tool where they say how the package is released.",
      },
      {
        file: 'README.md',
        projects: ['workspace-checks'],
        reason: 'The root README links the package that checks the boundary rule.',
      },
      {
        file: 'scripts/',
        projects: ['harness-kit'],
        reason: "The root's scripts run the harness kit: prepare builds it on every install, so its hooks run, and stop-check hands it a Stop payload, run from source, so CI runs the configuration's stop checks on a pull request.",
      },
      {
        file: 'tooling/harness/',
        projects: ['harness-kit', 'release-kit', 'workspace-checks'],
        reason:
          "The modules of the root's harness configuration, which hold the answers of its own Policies, import the harness kit; the `merge-target` Policy guards the harness kit and workspace-checks, which run and check an agent's work, and knows a release pull request by the branch release-kit gives it, so no agent merges one of these into `main`.",
      },
    ],
    repository: {
      name: 'workshop',
      places: [
        {
          file: '.agents/skills/impeccable/reference/document.md',
          reason: 'Not this repository: a vendored third-party text uses the word on its own (.agents/VENDORED.md).',
        },
        {
          file: '.agents/skills/impeccable/reference/shape.md',
          reason: 'Not this repository: a vendored third-party text uses the word on its own (.agents/VENDORED.md).',
        },
        {
          file: '.agents/skills/impeccable/reference/visualize.md',
          reason: 'Not this repository: a vendored third-party text uses the word on its own (.agents/VENDORED.md).',
        },
        {
          file: 'docs/agents/commands-and-permissions.md',
          reason: 'The agent instructions name the repository the issues and pull requests live in, for `gh api`.',
        },
        {
          file: 'apps/docs/CHANGELOG.md',
          reason: "The release tool writes the docs site's changelog, whose links to the followed packages' releases carry the repository's address.",
        },
        {
          file: 'docs/agents/issue-tracker.md',
          reason: "The issue tracker's commands name the repository their REST paths and searches address.",
        },
        {
          file: 'package-lock.json',
          reason: 'The lockfile names the root package.',
        },
        {
          file: 'package.json',
          reason: "The root package takes the repository's name.",
        },
        {
          file: 'projects/owner-dashboard/packages/documents/src/shared/model/github-reference.ts',
          reason: "The address every link of the Dashboard leads into: its documents hold only an issue's or a pull request's path.",
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--calm.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--dark.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--hours-later.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--incomplete.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--main.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--not-saved.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--nothing-decided.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page--phone.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page-long-texts--main.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/owner-dashboard/apps/page/tests/accessibility/owner-dashboard-page-page-same-names--main.txt',
          reason: 'What a screen reader is told of the whole page, whose links carry the address of the repository.',
        },
        {
          file: 'projects/harness-kit/packages/harness-kit/docs/agents/releasing.md',
          reason: "The kit's release steps name the repository npm's trusted publisher must name.",
        },
        {
          file: 'projects/harness-kit/packages/harness-kit/package.json',
          reason: "The kit's published manifest names the repository it is published from (`repository.url`) and its issues (`bugs`).",
        },
        {
          file: 'projects/harness-kit/packages/harness-kit/tests/helpers/repository-merges.ts',
          reason: "The suites that run the repository's own harness configuration write the merges its `merge-target` Policy accepts, which name the repository.",
        },
        {
          file: 'projects/release-kit/packages/release-kit/package.json',
          reason: "release-kit's manifest names the repository it is published from (`repository.url`), which npm's trusted publishing and provenance need.",
        },
        {
          file: 'projects/workspace-checks/packages/workspace-checks/AGENTS.md',
          reason: "The package's first-release steps name the repository npm's trusted publisher must name.",
        },
        {
          file: 'projects/workspace-checks/packages/workspace-checks/package.json',
          reason: "The package's published manifest names the repository it is published from (`repository.url`), which npm's trusted publishing and provenance need.",
        },
        {
          file: 'README.md',
          reason: 'The root README is titled after the repository it describes.',
        },
        {
          file: 'tooling/harness/low-risk-merge.ts',
          reason: 'The `merge-target` Policy names, in this module of it, the repository whose pull requests it asks GitHub about, and accepts a `gh api` merge of no other.',
        },
      ],
    },
    retired: [
      {
        allowedIn: [],
        name: '@studio/',
      },
      {
        allowedIn: [],
        name: 'studio-lint',
      },
      {
        allowedIn: [],
        name: 'STUDIO_LINT',
      },
      {
        allowedIn: [],
        name: 'STUDIO_COVERAGE',
      },
      {
        allowedIn: [],
        name: 'flux-person-compose-studio',
      },
      {
        allowedIn: [],
        name: '@microeinhundert/studio-',
      },
      {
        allowedIn: [],
        name: '@microeinhundert/plugin-cli',
      },
      {
        allowedIn: [],
        name: '@microeinhundert/openai-plugin-cli',
      },
      {
        allowedIn: [],
        name: '@microeinhundert/recast-',
      },
      {
        allowedIn: [],
        name: 'rebuild-plan',
      },
      // One technology in its spellings, since a name is matched in its case:
      // no project uses it, and the vendored skill lists it among others.
      {
        allowedIn: ['.agents/skills/impeccable/'],
        name: 'three.js',
      },
      {
        allowedIn: ['.agents/skills/impeccable/'],
        name: 'Three.js',
      },
      {
        allowedIn: ['.agents/skills/impeccable/'],
        name: 'THREE.js',
      },
      {
        allowedIn: ['.agents/skills/impeccable/'],
        name: 'threejs',
      },
      {
        allowedIn: ['.agents/skills/impeccable/'],
        name: 'Threejs',
      },
      {
        allowedIn: ['.agents/skills/impeccable/'],
        name: 'ThreeJS',
      },
    ],
  },
  naming: {
    projectPackage: '{scope}{project}-{name}',
    scope: '@microeinhundert/',
  },
  projectFiles: {
    glossary: {
      file: 'GLOSSARY.md',
      map: 'GLOSSARY-MAP.md',
    },
    required: ['README.md', 'AGENTS.md'],
  },
});
