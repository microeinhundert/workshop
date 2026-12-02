import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * No push from the agent writes `main` or a release branch, forced or not: it pushes the branch it works on, and a
 * person moves the shared ones.
 */
export default defineConfig({
  policies: [
    {
      id: 'push-target',
      options: {
        protectedBranches: ['main', 'release/*'],
      },
      use: 'push-target',
    },
  ],
});
