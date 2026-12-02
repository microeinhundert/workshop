import { assert, describe, it } from '@effect/vitest';

import { assertReports, problemsOf, VALID_CATALOG } from '#tests/helpers/project-catalogs.ts';

/**
 * The projects of the valid catalog.
 */
const VALID_PROJECTS = [
  {
    group: 'platform',
    kind: 'app',
    name: 'api',
  },
  {
    group: 'platform',
    kind: 'tool',
    name: 'scripts',
  },
];

/**
 * The first project of the valid catalog.
 */
const API_ENTRY = {
  group: 'platform',
  kind: 'app',
  name: 'api',
};

describe('requireValidCatalog', () => {
  it('passes a valid catalog', () => {
    assert.deepStrictEqual(problemsOf(VALID_CATALOG), []);
  });

  it('names a duplicate name, also one listed both in projects and excluded', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      excluded: ['scripts', 'archive'],
      projects: [...VALID_PROJECTS, API_ENTRY],
    });

    assertReports(problems, ['project api: the name is listed more than once', 'project scripts: the name is listed more than once']);
  });

  it('names a group the catalog does not declare and a group key it does not know', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      groups: {
        platform: {
          slack: {
            channel: '#platform',
          },
        },
      },
      projects: [
        {
          group: 'billing',
          kind: 'app',
          name: 'api',
        },
      ],
    });

    assertReports(problems, ['groups.platform.slack: Expected no excess property']);
    assert.deepStrictEqual(
      problemsOf({
        ...VALID_CATALOG,
        projects: [
          {
            group: 'billing',
            kind: 'app',
            name: 'api',
          },
        ],
      }),
      ['project api: the group billing is not declared in groups'],
    );
  });

  it('names a kind the catalog does not declare, and a deprecated that is not a boolean', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      projects: [
        {
          group: 'platform',
          kind: 'library',
          name: 'api',
        },
        {
          deprecated: 'yes',
          group: 'platform',
          kind: 'tool',
          name: 'scripts',
        },
      ],
    });

    assert.deepStrictEqual(problems, ['projects[1].deprecated: Expected boolean']);
    assertReports(
      problemsOf({
        ...VALID_CATALOG,
        projects: [
          {
            group: 'platform',
            kind: 'library',
            name: 'api',
          },
        ],
      }),
      ['project api: the kind library is not declared in kinds'],
    );
  });

  it('names every stack problem and passes a stack override from the configured stacks', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      kinds: {
        app: {
          stack: 'cobol',
        },
        service: {},
        tool: {
          stack: 'node',
          stackless: true,
        },
      },
      projects: [
        {
          group: 'platform',
          kind: 'app',
          name: 'api',
          stack: 'fortran',
        },
        {
          group: 'platform',
          kind: 'tool',
          name: 'scripts',
          stack: 'node',
        },
        {
          group: 'platform',
          kind: 'service',
          name: 'worker',
        },
      ],
    });

    assertReports(problems, [
      'kind app: the stack cobol is not a configured stack (ruby, node, kustomize)',
      'kind tool: a stackless kind takes no stack default',
      'project api: the stack fortran is not a configured stack',
      'project scripts: a project of the stackless kind tool takes no stack',
      'project worker: no stack; give the project a stack, or its kind service a default stack',
    ]);
    assert.deepStrictEqual(
      problemsOf({
        ...VALID_CATALOG,
        projects: [
          {
            group: 'platform',
            kind: 'app',
            name: 'api',
            stack: 'ruby',
          },
        ],
      }),
      [],
    );
  });

  it('labels a problem of a listed project by its path, the project’s index', () => {
    const problems = problemsOf({
      ...VALID_CATALOG,
      projects: [
        {
          group: 'platform',
          kind: 'app',
        },
      ],
    });

    assert.deepStrictEqual(problems, ['projects[0].name: Missing key']);
  });
});
