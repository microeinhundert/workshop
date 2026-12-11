import type { Layout, Naming, ProjectFiles } from '#src/features/config/model/repository-description.ts';

/**
 * A monorepo of projects as the pure-logic tests describe it: shared workspaces in `apps/` and `packages/`, projects
 * in `projects/` with their own `apps/` and `packages/`.
 */
export const PROJECTS_LAYOUT: Layout = {
  projects: {
    folder: 'projects',
    globs: ['apps/*', 'packages/*'],
  },
  shared: ['apps/*', 'packages/*'],
};

/**
 * The naming rule of the pure-logic tests: the `@microeinhundert/` scope and the default shape of a project's package.
 */
export const PROJECTS_NAMING: Naming = {
  projectPackage: '{scope}{project}-{name}',
  scope: '@microeinhundert/',
};

/**
 * The files every project holds in the pure-logic tests: a README and agent instructions, and a glossary linked from
 * the map at the root.
 */
export const PROJECT_FILES: ProjectFiles = {
  glossary: {
    file: 'GLOSSARY.md',
    map: 'GLOSSARY-MAP.md',
  },
  required: ['README.md', 'AGENTS.md'],
};
