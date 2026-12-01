import type { HarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';

/**
 * A small reference written by hand, for the cases the kit's own does not hold: a required flag, a formatter that is
 * never missing, an operation of a contract of its own.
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
          name: 'name',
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
  globalFlags: [],
  policies: [
    {
      agentTypes: ['verifier'],
      defaultId: null,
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
    command: [],
    formatter: [
      {
        globs: ['**/*.x'],
        missingHint: null,
        name: 'xfmt',
        run: ['xfmt', '{file}'],
        whenFile: 'x.json',
      },
    ],
    gitConventions: [],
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
