import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/workspace-checks/testing';

/**
 * A CI workflow that runs the format check and the tests with coverage,
 * uses one action by its tag, restores a cache key nothing saves.
 */
const CI = unindent`
  on: [push]
  jobs:
    tasks:
      steps:
        - uses: actions/checkout@v4
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: task-cache
        - run: EVERY='fmt:check test:coverage' npx vp run every
`;

/**
 * A release workflow that calls CI.
 */
export const RELEASE_WORKFLOW = unindent`
  on: [push]
  jobs:
    verify:
      uses: ./.github/workflows/ci.yml
`;

/**
 * A repository whose root `check` script runs the format check, the lint and the tests, with the workflows above.
 */
export const WORKFLOW_REPOSITORY: FileTree = {
  '.github/workflows/ci.yml': CI,
  '.github/workflows/release.yml': RELEASE_WORKFLOW,
  'package.json': {
    name: 'root',
    scripts: {
      check: "EVERY='fmt:check lint test' vp run every",
    },
    workspaces: [],
  },
};

/**
 * A repository whose composite action uses an action by its tag, restores a key the workflow saves and one nothing
 * saves, and saves the key the workflow restores; a folder of its actions folder without an `action.yml` is no action.
 */
export const ACTION_REPOSITORY: FileTree = {
  '.github/actions/install/action.yml': unindent`
    name: Install
    runs:
      using: composite
      steps:
        - uses: actions/setup-node@v6
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: node-modules
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: npm-cache
        - uses: actions/cache/save@0123456789abcdef0123456789abcdef01234567
          with:
            key: browsers
  `,
  '.github/actions/notes/README.md': 'Notes on the actions.\n',
  '.github/actions/README.md': 'The repository’s composite actions.\n',
  '.github/workflows/ci.yml': unindent`
    on: [push]
    jobs:
      tasks:
        steps:
          - uses: ./.github/actions/install
          - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
            with:
              key: browsers
          - uses: actions/cache/save@0123456789abcdef0123456789abcdef01234567
            with:
              key: node-modules
  `,
  'package.json': {
    name: 'root',
    workspaces: [],
  },
};
