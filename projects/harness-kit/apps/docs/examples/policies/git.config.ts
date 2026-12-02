import { defineConfig, GIT_CONVENTIONS } from '@microeinhundert/harness-kit';
import { Array } from '@microeinhundert/harness-kit/effect';

/**
 * The branches no agent commits or pushes to directly.
 */
const SHARED_BRANCHES = ['main', 'develop'];

/**
 * The entries of the preset this configuration writes itself, with options of its own.
 */
const OWN_ENTRIES = ['branch-name', 'push-target'];

/**
 * The git conventions preset, with two shared branches for the branch and push guards and the team's task types; a
 * squash merge refused onto the release branches; and merging or approving pull requests left to people.
 */
export default defineConfig({
  policies: [
    ...Array.filter(GIT_CONVENTIONS, (entry) => {
      return !Array.contains(OWN_ENTRIES, entry.id);
    }),
    {
      id: 'branch-name',
      options: {
        protectedBranches: SHARED_BRANCHES,
        taskTypes: ['feat', 'fix', 'chore', 'docs'],
      },
      use: 'branch-name',
    },
    {
      id: 'push-target',
      options: {
        protectedBranches: SHARED_BRANCHES,
      },
      use: 'push-target',
    },
    {
      id: 'merge-method',
      options: {
        rules: [
          {
            forbid: ['squash'],
            onto: ['release/*'],
          },
        ],
      },
      use: 'merge-method',
    },
    {
      id: 'forge-guard',
      use: 'forge-guard',
    },
  ],
});
