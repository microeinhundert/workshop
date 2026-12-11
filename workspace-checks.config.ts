import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';
import { defineConfig } from '@microeinhundert/workspace-checks';

/**
 * The repository's workspace-checks configuration: the layout of its monorepo of projects (ADR 0015), the naming rule,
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
        file: '.agents/skills/impeccable/reference/new-work.md',
        projects: ['studio'],
        reason: 'Not this project: a vendored third-party skill (.agents/VENDORED.md), installed by the skills CLI and not edited here, uses the word in its own text.',
      },
      {
        file: '.agents/skills/pr/SKILL.md',
        projects: ['studio'],
        reason: 'Not this project: a vendored third-party skill (.agents/VENDORED.md), installed by the skills CLI and not edited here, uses the word in its own text.',
      },
      {
        file: '.changeset/',
        projects: ['harness-kit', 'release-kit', 'workspace-checks'],
        reason: 'The pending changesets name the published packages they bump, as the release tool reads them.',
      },
      {
        file: '.claude/settings.json',
        projects: ['harness-kit'],
        reason: "The generated hook settings run the harness kit's bin, which the root consumes for its own hooks.",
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
        file: '.github/workflows/studio-browser-tests.yml',
        projects: ['studio'],
        reason: "The Studio's browser-tests workflow, named after the project.",
      },
      {
        file: '.github/workflows/studio-release.yml',
        projects: ['studio'],
        reason: "The Studio's release workflow, named after the project.",
      },
      {
        file: '.github/workflows/studio.yml',
        projects: ['studio'],
        reason: "The Studio's own CI workflow, named after the project.",
      },
      {
        file: '.github/workflows/workspace-checks-release.yml',
        projects: ['release-kit', 'workspace-checks'],
        reason: "workspace-checks' release workflow, named after the project; it calls release-kit's reusable workflow with workspace-checks' release configuration and builds release-kit's command line before each job.",
      },
      {
        file: 'AGENTS.md',
        projects: ['workspace-checks'],
        reason: "The agent instructions name the root's workspace-checks.config.ts, where a consumption point is listed, and link the package that checks the boundary rule and the ADR that publishes it.",
      },
      {
        file: 'GLOSSARY-MAP.md',
        projects: ['harness-kit', 'release-kit', 'studio', 'workspace-checks'],
        reason: 'The glossary map is the one index of the contexts, one per project.',
      },
      {
        file: 'GLOSSARY.md',
        projects: ['release-kit'],
        reason: "The repository's glossary warns that release-kit's Project is not a project of this repository, the one term both contexts define.",
      },
      {
        file: 'README.md',
        projects: ['workspace-checks'],
        reason: 'The root README links the package that checks the boundary rule and the ADR whose exception lets shared code depend on it.',
      },
      {
        file: 'apps/docs/CHANGELOG.md',
        projects: ['harness-kit', 'release-kit'],
        reason: "The release tool writes the docs site's changelog, which names each package the site follows with the release it was built after.",
      },
      {
        file: 'apps/docs/README.md',
        projects: ['release-kit'],
        reason: 'The docs shell is released by release-kit: its README names the tool, its reusable workflow and its setup command where it says how the site is deployed.',
      },
      {
        file: 'apps/docs/release.config.ts',
        projects: ['harness-kit', 'release-kit'],
        reason: "The docs release's configuration, read by release-kit: its Pages target follows the packages the site documents, by their package names.",
      },
      {
        file: 'docs/adr/0015-one-monorepo-of-projects.md',
        projects: ['workspace-checks'],
        reason: "The boundary rule's decision names the root's workspace-checks.config.ts that lists the consumption points, and links ADR 0031, which amends it, by its file name.",
      },
      {
        file: 'docs/adr/0030-workspace-checks-is-a-configurable-kit.md',
        projects: ['workspace-checks'],
        reason: 'The decision that made workspace-checks a configurable kit, taken while it was a shared package; the root consumes the kit it describes.',
      },
      {
        file: 'docs/adr/0031-workspace-checks-is-published-and-shared-code-may-use-a-published-project-package.md',
        projects: ['workspace-checks'],
        reason: 'The decision that publishes workspace-checks from its project and lets repository-checks, a shared package, depend on it.',
      },
      {
        file: 'harness.config.ts',
        projects: ['harness-kit', 'release-kit'],
        reason: "The root's harness configuration imports the harness kit and names its paths, and runs release-kit's changeset check at a stop; a person edits it (the kit's self-protection).",
      },
      {
        file: 'package-lock.json',
        projects: ['harness-kit', 'release-kit', 'studio', 'workspace-checks'],
        reason: 'The lockfile names every workspace.',
      },
      {
        file: 'package.json',
        projects: ['harness-kit', 'studio', 'workspace-checks'],
        reason: "The root's dependencies on the harness kit and workspace-checks, its scripts that run the Studio's dev server and browser-tests command, and its workspace:check script that runs the workspace-checks bin.",
      },
      {
        file: 'packages/repository-checks/',
        projects: ['workspace-checks'],
        reason: "The repository's own Checks are built on workspace-checks' library (ADR 0031): its dependency entry, imports, turbo tasks after the kit's build, and the README and descriptions that say so.",
      },
      {
        file: 'projects/harness-kit/AGENTS.md',
        projects: ['release-kit'],
        reason: 'harness-kit is released by release-kit (its ADR 0028): the doc names the tool, its commands and its reusable workflow where it says how the kit is released.',
      },
      {
        file: 'projects/harness-kit/docs/adr/0017-harness-kit-is-published-to-npm-by-trusted-publishing.md',
        projects: ['release-kit'],
        reason: "Its status line points to ADR 0028, which hands harness-kit's releases to release-kit.",
      },
      {
        file: 'projects/harness-kit/docs/adr/0018-harness-kit-releases-are-staged-and-approved.md',
        projects: ['release-kit'],
        reason: "Its status line points to ADR 0028, which hands harness-kit's releases to release-kit.",
      },
      {
        file: 'projects/harness-kit/docs/adr/0028-harness-kit-is-released-by-release-kit.md',
        projects: ['release-kit'],
        reason: 'The decision that release-kit releases harness-kit, naming the tool it consumes.',
      },
      {
        file: 'projects/harness-kit/docs/reference-harness/inventory/01-core-hooks.md',
        projects: ['studio'],
        reason: 'Not this project: the reference harness quotes another organisation, refine-studio, as written (its README).',
      },
      {
        file: 'projects/harness-kit/docs/reference-harness/inventory/03-tracker-jira.md',
        projects: ['studio'],
        reason: 'Not this project: the reference harness quotes another organisation, refine-studio, as written (its README).',
      },
      {
        file: 'projects/harness-kit/docs/reference-harness/inventory/04-stacks-backend-frontend.md',
        projects: ['studio'],
        reason: 'Not this project: the reference harness quotes another organisation, refine-studio, as written (its README).',
      },
      {
        file: 'projects/harness-kit/docs/reference-harness/inventory/05-ops.md',
        projects: ['studio'],
        reason: 'Not this project: the reference harness quotes another organisation, refine-studio, as written (its README).',
      },
      {
        file: 'projects/harness-kit/docs/reference-harness/inventory/06-bin-tooling.md',
        projects: ['studio'],
        reason: 'Not this project: the reference harness quotes another organisation, refine-studio, as written (its README).',
      },
      {
        file: 'projects/harness-kit/docs/reference-harness/spec.md',
        projects: ['studio'],
        reason: 'Not this project: the reference harness quotes another organisation, refine-studio, as written (its README).',
      },
      {
        file: 'projects/harness-kit/packages/harness-kit/README.md',
        projects: ['release-kit'],
        reason: 'harness-kit is released by release-kit (its ADR 0028): the doc names the tool, its commands and its reusable workflow where it says how the kit is released.',
      },
      {
        file: 'projects/harness-kit/packages/harness-kit/package.json',
        projects: ['release-kit'],
        reason: "A devDependency on @microeinhundert/release-kit, whose defineConfig harness-kit's release configuration imports.",
      },
      {
        file: 'projects/harness-kit/packages/harness-kit/release.config.ts',
        projects: ['release-kit'],
        reason: "harness-kit's release configuration imports release-kit's defineConfig; release-kit reads it as harness-kit's Project.",
      },
      {
        file: 'projects/harness-kit/packages/harness-kit/turbo.json',
        projects: ['release-kit'],
        reason: "harness-kit's lint runs after release-kit's build, whose declarations release.config.ts imports.",
      },
      {
        file: 'projects/workspace-checks/packages/workspace-checks/README.md',
        projects: ['release-kit'],
        reason: 'workspace-checks is released by release-kit (ADR 0031): the doc names the tool, its commands and its skill where it says how the package is released.',
      },
      {
        file: 'projects/workspace-checks/packages/workspace-checks/package.json',
        projects: ['release-kit'],
        reason: "A devDependency on @microeinhundert/release-kit, whose defineConfig workspace-checks' release configuration imports, and the scripts that build it before the lint and the type check.",
      },
      {
        file: 'projects/workspace-checks/packages/workspace-checks/release.config.ts',
        projects: ['release-kit'],
        reason: "workspace-checks' release configuration imports release-kit's defineConfig; release-kit reads it as workspace-checks' Project.",
      },
      {
        file: 'projects/workspace-checks/packages/workspace-checks/turbo.json',
        projects: ['release-kit'],
        reason: "workspace-checks' lint runs after release-kit's build, whose declarations release.config.ts imports.",
      },
      {
        file: 'projects/harness-kit/docs/adr/0019-the-kits-share-one-bundled-foundation.md',
        projects: ['workspace-checks'],
        reason: 'The decision that extracted the kit foundation names workspace-checks, one of the kits it was extracted for and that is built on it.',
      },
      {
        file: 'scripts/prepare.sh',
        projects: ['harness-kit'],
        reason: "The root's prepare script builds the harness kit on every install, so its hooks run.",
      },
      {
        file: 'scripts/stop-check.sh',
        projects: ['harness-kit'],
        reason: "The root's stop:check script hands the harness kit a Stop payload, so CI runs the configuration's stop checks on a pull request.",
      },
      {
        file: 'turbo.json',
        projects: ['workspace-checks'],
        reason: "The root's workspace:check task runs the workspace-checks bin after the package's build.",
      },
      {
        file: 'vite.config.ts',
        projects: ['workspace-checks'],
        reason: "The root's format configuration leaves out workspace-checks.baseline.json, which the workspace-checks bin writes in its own layout.",
      },
    ],
    repository: {
      name: 'workshop',
      places: [
        {
          file: '.agents/skills/effect/references/community-sources.md',
          reason: 'Not this repository: the playbook cites the external effect-workshop repository by its name.',
        },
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
          file: 'AGENTS.md',
          reason: 'The agent instructions name the repository the issues live in, for `gh api`.',
        },
        {
          file: 'README.md',
          reason: 'The root README is titled after the repository it describes.',
        },
        {
          file: 'apps/docs/CHANGELOG.md',
          reason: "The release tool writes the docs site's changelog, whose links to the followed packages' releases carry the repository's address.",
        },
        {
          file: 'docs/adr/0015-one-monorepo-of-projects.md',
          reason: 'The decision that named the repository records the name it chose.',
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
          file: 'projects/harness-kit/apps/docs/src/shared/model/profile.ts',
          reason: "The docs contribution links its pages' sources and the glossary to this repository on GitHub.",
        },
        {
          file: 'projects/harness-kit/apps/docs/tests/shared/model/kit-docs-pages.test.ts',
          reason: "The docs contribution's tests assert the links its pages make to this repository on GitHub.",
        },
        {
          file: 'projects/harness-kit/packages/harness-kit/README.md',
          reason: "The kit's release steps name the repository npm's trusted publisher must name.",
        },
        {
          file: 'projects/harness-kit/packages/harness-kit/package.json',
          reason: "The kit's published manifest names the repository it is published from (`repository.url`) and its issues (`bugs`).",
        },
        {
          file: 'projects/workspace-checks/packages/workspace-checks/README.md',
          reason: "The package's first-release steps name the repository npm's trusted publisher must name.",
        },
        {
          file: 'projects/workspace-checks/packages/workspace-checks/package.json',
          reason: "The package's published manifest names the repository it is published from (`repository.url`), which npm's trusted publishing and provenance need.",
        },
        {
          file: 'projects/release-kit/packages/release-kit/package.json',
          reason: "release-kit's manifest names the repository it is published from (`repository.url`), which npm's trusted publishing and provenance need.",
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
        allowedIn: ['projects/studio/'],
        name: 'flux-person-compose-studio',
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
