import { defineConfig, GIT_SAFETY } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY, 'Edit(/package-lock.json)'],
  },
  policies: [
    {
      id: 'work-saved',
      options: {
        require: ['committed', 'pushed'],
      },
      use: 'work-saved',
    },
  ],
});
