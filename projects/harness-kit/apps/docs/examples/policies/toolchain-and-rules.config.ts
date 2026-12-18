import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Rules written into `.claude/rules/` by `settings sync` (the team's always-on rules, then those of the repository's
 * stack), and the toolchain checked: `jq` installed, and Node on the major version `.nvmrc` pins. The `core` plugin is
 * named when a newer version of it is installed beside the one the session runs.
 */
export default defineConfig({
  policies: [
    {
      id: 'rules',
      options: {
        sources: [
          {
            from: 'rules',
            scope: 'always',
          },
          {
            from: 'rules/stacks/{stack}',
            into: '{stack}',
            scope: 'stack',
          },
        ],
      },
      use: 'rules',
    },
    {
      id: 'toolchain',
      options: {
        pins: [
          {
            expectFromFile: '.nvmrc',
            match: 'major',
            name: 'node',
            versionCommand: ['node', '-v'],
          },
        ],
        required: [
          {
            hint: 'brew install jq',
            name: 'jq',
          },
        ],
      },
      use: 'toolchain',
    },
    {
      id: 'plugin-freshness',
      options: {
        plugins: ['core'],
      },
      use: 'plugin-freshness',
    },
  ],
});
