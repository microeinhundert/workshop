import type { DocsProfile } from '@microeinhundert/docs';

/**
 * What workspace-checks' docs say of themselves: the name of the sub-site, the sentence the landing page of the
 * documented projects lists it by, and the npm package they document.
 */
export const PROFILE: DocsProfile = {
  description:
    'Whole-repository checks for an npm-workspaces monorepo: where each workspace sits and what it is called, which depends on which, where a name may appear and where links lead, compared with a baseline of the Violations the repository already has.',
  package: '@microeinhundert/workspace-checks',
  title: 'workspace-checks',
};
