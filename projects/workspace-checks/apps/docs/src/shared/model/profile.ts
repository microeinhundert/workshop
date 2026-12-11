import type { DocsProfile } from '@microeinhundert/docs/shared/model/contribution.ts';

/**
 * What workspace-checks' docs say of themselves: the name of the sub-site and the sentence the landing page of the
 * documented projects lists it by.
 */
export const PROFILE: DocsProfile = {
  description:
    'Whole-repository checks for an npm-workspaces monorepo: where each workspace sits and what it is called, which depends on which, where a name may appear and where links lead, compared with a baseline of the Violations the repository already has.',
  title: 'workspace-checks',
};
