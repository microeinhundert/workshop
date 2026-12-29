import { defineConfig, GIT_SAFETY } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY, 'Edit(/secrets/**)'],
  },
  policies: [],
  sandbox: {
    allowUnsandboxedCommands: false,
    enabled: true,
    failIfUnavailable: true,
  },
});
