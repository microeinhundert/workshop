import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    deny: ['Edit(/secrets/**)', 'Edit(/.env)', 'Edit(/.env.*)', 'Read(/secrets/**)', 'Read(/.env)', 'Read(/.env.*)'],
  },
  policies: [],
});
