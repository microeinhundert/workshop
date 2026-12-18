import { defineConfig, GIT_SAFETY, KUBECTL_READ_ONLY, PUBLISHING } from '@microeinhundert/harness-kit';

/**
 * The permission rules of a repository: the presets for git, `kubectl` and publishing, the rules of the repository's
 * own (no write to the lockfile or to `secrets/`, no read of a `.env` file), a question before every push, and the
 * sandbox switched on, with no way out of it for a command.
 */
export default defineConfig({
  permissions: {
    ask: ['Bash(git push *)'],
    deny: [...GIT_SAFETY, ...KUBECTL_READ_ONLY, ...PUBLISHING, 'Edit(/package-lock.json)', 'Edit(/secrets/**)', 'Read(/.env)'],
  },
  policies: [],
  sandbox: {
    allowUnsandboxedCommands: false,
    enabled: true,
    failIfUnavailable: true,
  },
});
