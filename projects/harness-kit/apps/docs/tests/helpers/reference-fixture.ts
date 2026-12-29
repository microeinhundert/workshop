import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';

/**
 * A small reference written by hand, for the cases the kit's own does not hold: a required
 * flag, a formatter that is never missing, an operation of a contract of its own.
 */
export const REFERENCE_FIXTURE: HarnessKitReference = {
  adapters: ['github'],
  commands: [
    {
      arguments: [
        {
          description: 'Files',
          name: 'file',
          required: false,
          type: 'string',
          variadic: true,
        },
      ],
      description: 'Run with {braces} and <angles>',
      flags: [
        {
          aliases: ['-n'],
          description: '',
          isOnByDefault: false,
          name: 'name',
          negation: null,
          required: true,
          type: 'string',
        },
      ],
      path: ['tool', 'run'],
      subcommands: [],
      usage: 'tool run [flags] <file>...',
    },
  ],
  configuration: {
    keys: [
      {
        name: 'policies',
        required: true,
        schema: {
          type: 'array',
        },
      },
    ],
    schema: {
      type: 'object',
    },
  },
  findingReaders: [
    {
      name: 'xlint',
      shows: 'shows a finding once',
    },
  ],
  globalFlags: [],
  policies: [
    {
      agentTypes: ['verifier'],
      events: null,
      failMode: 'closed',
      name: 'gate',
      options: {
        properties: {
          globs: {
            description: 'Globs.',
            items: {
              type: 'string',
            },
            type: 'array',
          },
          items: {
            items: {
              anyOf: [
                {
                  properties: {
                    file: {
                      not: {},
                    },
                    name: {
                      type: 'string',
                    },
                    strict: {
                      default: true,
                      description: 'Whether it holds.',
                      type: 'boolean',
                    },
                    version: {
                      type: 'string',
                    },
                  },
                  required: ['name', 'version'],
                  type: 'object',
                },
                {
                  properties: {
                    file: {
                      type: 'string',
                    },
                    name: {
                      type: 'string',
                    },
                    strict: {
                      default: true,
                      description: 'Whether it holds.',
                      type: 'boolean',
                    },
                  },
                  required: ['name', 'file'],
                  type: 'object',
                },
              ],
            },
            type: 'array',
          },
          mode: {
            default: 'a',
            description: 'Which {mode} it | uses.',
            enum: ['a', 'b'],
            type: 'string',
          },
          run: {
            type: 'string',
          },
        },
        required: ['run'],
        type: 'object',
      },
      timeoutMillis: 1000,
      tools: ['Bash'],
    },
  ],
  presets: {
    formatter: [
      {
        globs: ['**/*.x'],
        missingHint: null,
        name: 'xfmt',
        run: ['xfmt', '{file}'],
        whenFiles: ['x.json'],
        wrapIf: null,
      },
    ],
    linter: [
      {
        findings: 'xlint',
        findingsExitCodes: [1, 3],
        globs: ['**/*.x'],
        missingHint: 'install xlint',
        name: 'xlint',
        needs: 'an `x.json` that names its files',
        rerunOn: ['x.json', '**/*.xh'],
        run: ['xlint', '{files}'],
        whenFiles: [],
        wrapIf: null,
      },
      {
        findings: null,
        findingsExitCodes: null,
        globs: ['**/*.y'],
        missingHint: null,
        name: 'ylint',
        needs: null,
        rerunOn: [],
        run: ['ylint'],
        whenFiles: ['.ylint', 'ylint.json'],
        wrapIf: {
          file: 'y.lock',
          prefix: ['y', 'run'],
        },
      },
    ],
    permissions: [
      {
        name: 'SAFE_RULES',
        rules: ['Bash(rm -rf*)', 'Edit(/secrets/**)'],
      },
    ],
  },
  protocol: {
    contracts: {
      custom: {
        ping: {
          request: {
            type: 'object',
          },
          response: {
            type: 'object',
          },
        },
      },
    },
    protocol: 1,
    refusal: {
      type: 'object',
    },
  },
};
