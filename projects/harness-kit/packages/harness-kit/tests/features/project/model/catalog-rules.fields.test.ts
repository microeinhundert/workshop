import { assert, describe, it } from '@effect/vitest';

import { assertReports, problemsOf, VALID_CATALOG } from '#tests/helpers/project-catalogs.ts';

describe('requireValidCatalog fields', () => {
  it('names a gates override or default that is not a list or is empty, each kind holding its own defaults', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      kinds: {
        app: {
          gates: 'npm test',
          stack: 'node',
        },
        tool: {
          gates: [],
          stackless: true,
        },
      },
      projects: [
        {
          gates: 'npm test',
          group: 'platform',
          kind: 'app',
          name: 'api',
        },
        {
          gates: [],
          group: 'platform',
          kind: 'tool',
          name: 'scripts',
        },
      ],
    });

    assertReports(problems, ['kinds.app.gates: Expected array', 'kinds.tool.gates', 'projects[0].gates: Expected array', 'projects[1].gates']);
  });

  it('names deploy branches that are not a list or empty, and passes a project override', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      kinds: {
        app: {
          deploy_branches: 'release/*',
          stack: 'node',
        },
        tool: {
          deploy_branches: [],
          stackless: true,
        },
      },
      projects: [
        {
          deploy_branches: 'main',
          group: 'platform',
          kind: 'app',
          name: 'api',
        },
        {
          deploy_branches: [],
          group: 'platform',
          kind: 'tool',
          name: 'scripts',
        },
      ],
    });

    assertReports(problems, ['kinds.app.deploy_branches: Expected array', 'kinds.tool.deploy_branches', 'projects[0].deploy_branches: Expected array', 'projects[1].deploy_branches']);
    assert.deepStrictEqual(
      problemsOf({
        ...VALID_CATALOG,
        projects: [
          {
            deploy_branches: ['hotfix/*'],
            group: 'platform',
            kind: 'app',
            name: 'api',
          },
        ],
      }),
      [],
    );
  });

  it('names an error tracker field without a project, one that is not an object, and an unknown key', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      groups: {
        billing: {
          errors: 'billing',
        },
        platform: {
          errors: {
            organisation: 'acme',
          },
        },
      },
      projects: [],
    });

    assertReports(problems, ['groups.billing.errors: Expected object', 'groups.platform.errors.project: Missing key', 'groups.platform.errors.organisation: Expected no excess property']);
  });

  it('names a notify field without a channel, a channel that is not a text, one that is not an object, and an unknown key', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      groups: {
        billing: {
          notify: '#billing',
        },
        platform: {
          notify: {
            canvas: 'C1',
          },
        },
        support: {
          notify: {
            channel: 7,
          },
        },
      },
      projects: [],
    });

    assertReports(problems, ['groups.billing.notify: Expected object', 'groups.platform.notify.channel: Missing key', 'groups.platform.notify.canvas: Expected no excess property', 'groups.support.notify.channel: Expected string']);
  });
});
