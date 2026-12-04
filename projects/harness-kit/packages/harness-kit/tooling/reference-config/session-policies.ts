import type { ConfigEntryInput } from '@microeinhundert/harness-kit';

/**
 * The Policies that keep a session's working copy and machine ready: the rules (P1), the toolchain (P2) and the plugin
 * freshness (P3) at its start, the edited file formatted (P10), and the machine kept awake while a turn runs (P20).
 */
export const SESSION_POLICIES: readonly ConfigEntryInput[] = [
  {
    // P1: the rules every repository gets, those of its stack, and its group's variants of them.
    id: 'rules',
    options: {
      sources: [
        {
          from: 'rules/always',
          scope: 'always',
        },
        {
          from: 'rules/stacks/{stack}',
          into: '{stack}',
          scope: 'stack',
        },
        {
          from: 'rules/groups/{group}',
          into: '{stack}',
          scope: 'group',
        },
      ],
    },
    use: 'rules',
  },
  {
    // P2: the tools a session needs, and the pinned versions whose skew refuses prompts until it is fixed.
    id: 'toolchain',
    options: {
      pins: [
        {
          expectFromFile: '.node-version',
          hint: 'switch to the pinned Node with `nvm use`',
          match: 'major',
          name: 'node',
          versionCommand: ['node', '-v'],
        },
        {
          expectFromFile: '.ruby-version',
          hint: 'install the pinned Ruby with `rbenv install`',
          match: 'prefix',
          name: 'ruby',
          versionCommand: ['ruby', '-v'],
        },
      ],
      required: [
        {
          name: 'git',
        },
        {
          hint: 'install jq with your package manager',
          name: 'jq',
        },
      ],
    },
    use: 'toolchain',
  },
  {
    // P3: an installed plugin older than the newest version beside it in the cache is named at the start.
    id: 'plugin-freshness',
    use: 'plugin-freshness',
  },
  {
    // P10: the edited Ruby file is formatted with the formatter the folder configures; a formatter never blocks.
    id: 'format-ruby',
    options: {
      formatters: [
        {
          preset: 'standardrb',
          whenFile: '.standard.yml',
        },
        {
          preset: 'rubocop',
          whenFile: '.rubocop.yml',
        },
      ],
    },
    stack: 'ruby',
    use: 'format-on-edit',
  },
  {
    // P10: the edited web file is formatted with the project's Prettier.
    id: 'format-node',
    options: {
      formatters: [
        {
          preset: 'prettier',
        },
      ],
    },
    stack: 'node',
    use: 'format-on-edit',
  },
  {
    // P20: the machine stays awake while a turn runs.
    id: 'keep-awake',
    use: 'keep-awake',
  },
];
