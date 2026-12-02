import type { HarnessConfigInput } from '@microeinhundert/harness-kit';

import { DEPLOY_BRANCHES, TRACKER_PROJECT } from './stand-ins.ts';

/**
 * The projects the repositories belong to, by the name of their `origin`: a group, whose rules and tracker project they
 * share, and a kind, whose stack, deploy branches and gates (P18) they take.
 */
export const PROJECTS: NonNullable<HarnessConfigInput['projects']> = {
  source: {
    catalog: {
      groups: {
        platform: {
          tracker: {
            projects: [TRACKER_PROJECT],
          },
        },
      },
      kinds: {
        app: {
          deploy_branches: DEPLOY_BRANCHES,
          gates: [
            {
              exclusive: true,
              name: 'test',
              run: 'bin/test',
              timeout: 3600,
            },
            {
              name: 'lint',
              run: 'bin/lint',
            },
          ],
          stack: 'node',
        },
        gitops: {
          stack: 'kustomize',
        },
      },
      projects: [
        {
          group: 'platform',
          kind: 'app',
          name: 'web-app',
        },
        {
          group: 'platform',
          kind: 'gitops',
          name: 'cluster-config',
        },
      ],
    },
  },
};
