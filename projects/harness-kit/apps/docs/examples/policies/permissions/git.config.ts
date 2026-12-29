import { defineConfig, GIT_SAFETY } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    ask: ['Bash(git push origin main*)', 'Bash(git push origin release/*)'],
    deny: [...GIT_SAFETY, 'Edit(/package-lock.json)'],
  },
  policies: [],
});
