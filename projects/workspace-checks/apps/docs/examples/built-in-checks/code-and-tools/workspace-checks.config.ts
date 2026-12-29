import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    {
      id: 'unused-exports',
      options: {
        roots: ['packages/widgets/src/jobs'],
        testFolders: ['tests', '__tests__'],
      },
      use: 'unused-exports',
    },
    { id: 'mcp-parity', use: 'mcp-parity' },
    { id: 'vite-plus-pins', use: 'vite-plus-pins' },
  ],
});
