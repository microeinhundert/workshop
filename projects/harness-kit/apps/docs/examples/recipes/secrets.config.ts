import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The secrets of the repository kept from the agent: no write to `secrets/` or a `.env` file, by an editing tool or by
 * a redirection of the shell, and no read of them either. The harness's own files are protected without a rule.
 */
export default defineConfig({
  permissions: {
    deny: ['Edit(/secrets/**)', 'Edit(/.env)', 'Edit(/.env.*)', 'Read(/secrets/**)', 'Read(/.env)', 'Read(/.env.*)'],
  },
  policies: [],
});
