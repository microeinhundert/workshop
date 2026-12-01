import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Three command tables: kubectl kept read-only with every context named `prod-…` refused outright, the package
 * managers the repository does not use refused, and a `reviewer` subagent allowed only to read.
 */
export default defineConfig({
  policies: [
    {
      id: 'kubectl',
      options: {
        preset: 'kubectl',
        production: ['^prod-'],
      },
      use: 'command-policy',
    },
    {
      id: 'package-managers',
      options: {
        preset: 'package-manager',
      },
      use: 'command-policy',
    },
    {
      id: 'reviewer-commands',
      options: {
        agentTypes: ['reviewer'],
        allow: ['git status', 'git diff', 'git log', 'npm test'],
        default: 'deny',
        denyAssignments: true,
        denyWrites: true,
        message: 'The reviewer only reads: git status, git diff, git log and npm test.',
      },
      use: 'command-policy',
    },
  ],
});
