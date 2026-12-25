import { Effect } from 'effect';

import { decodeCommandLineReference } from '#src/shared/model/command-line-reference.ts';

/**
 * `--profile`, which `demo-kit` shares with every command below it, so the reference lists it with each.
 */
const PROFILE_FLAG = {
  aliases: ['-p'],
  description: 'The profile to run with',
  isOnByDefault: false,
  name: 'profile',
  negation: null,
  required: false,
  type: 'string',
};

/**
 * The flags of every command: `--help`, and `--color`, whose value may be left out.
 */
export const DEMO_GLOBAL_FLAGS = [
  {
    aliases: ['-h'],
    description: 'Show the help',
    isOnByDefault: false,
    name: 'help',
    negation: '--no-help',
    required: false,
    type: 'boolean',
  },
  {
    aliases: [],
    description: 'Colour the output',
    isOnByDefault: false,
    name: 'color',
    negation: null,
    required: false,
    type: '[=when]',
  },
];

/**
 * A kit's command line as its reference holds it: `demo-kit` with `plan --config <path> --quiet`, a `job` group that
 * keeps `--list` to itself and whose `build` takes `--out`, and a `run` that takes a script or its subcommand `all`,
 * with the shared `--profile` and the global flags.
 */
const DEMO_REFERENCE = {
  commands: [
    {
      arguments: [],
      description: 'Run the demo kit',
      flags: [PROFILE_FLAG],
      path: ['demo-kit'],
      subcommands: ['plan', 'job', 'run'],
      usage: 'demo-kit <subcommand> [flags]',
    },
    {
      arguments: [],
      description: 'Plan the releases',
      flags: [
        {
          aliases: [],
          description: 'The configuration to read',
          isOnByDefault: false,
          name: 'config',
          negation: null,
          required: true,
          type: 'string',
        },
        {
          aliases: ['-q'],
          description: 'Print nothing but problems',
          isOnByDefault: false,
          name: 'quiet',
          negation: '--no-quiet',
          required: false,
          type: 'boolean',
        },
        {
          aliases: [],
          description: 'Check the configuration first',
          isOnByDefault: true,
          name: 'validate',
          negation: '--skip-validate',
          required: false,
          type: 'boolean',
        },
        {
          aliases: [],
          description: 'Plan again after a refusal',
          isOnByDefault: false,
          name: 'force',
          negation: null,
          required: false,
          type: 'boolean',
        },
        PROFILE_FLAG,
      ],
      path: ['demo-kit', 'plan'],
      subcommands: [],
      usage: 'demo-kit plan --config string',
    },
    {
      arguments: [],
      description: 'The jobs of the workflow',
      flags: [
        {
          aliases: [],
          description: 'List the jobs',
          isOnByDefault: false,
          name: 'list',
          negation: '--no-list',
          required: false,
          type: 'boolean',
        },
        PROFILE_FLAG,
      ],
      path: ['demo-kit', 'job'],
      subcommands: ['build'],
      usage: 'demo-kit job <subcommand>',
    },
    {
      arguments: [
        {
          description: 'The version to build',
          name: 'version',
          required: true,
          type: 'string',
          variadic: false,
        },
      ],
      description: 'Build the artifacts',
      flags: [
        {
          aliases: ['-o'],
          description: 'The folder to write into',
          isOnByDefault: false,
          name: 'out',
          negation: null,
          required: true,
          type: 'directory',
        },
        PROFILE_FLAG,
      ],
      path: ['demo-kit', 'job', 'build'],
      subcommands: [],
      usage: 'demo-kit job build --out directory <version>',
    },
    {
      arguments: [
        {
          description: 'The script to run',
          name: 'script',
          required: false,
          type: 'string',
          variadic: false,
        },
      ],
      description: 'Run a script',
      flags: [PROFILE_FLAG],
      path: ['demo-kit', 'run'],
      subcommands: ['all'],
      usage: 'demo-kit run [script]',
    },
    {
      arguments: [],
      description: 'Run every script',
      flags: [PROFILE_FLAG],
      path: ['demo-kit', 'run', 'all'],
      subcommands: [],
      usage: 'demo-kit run all',
    },
  ],
  globalFlags: DEMO_GLOBAL_FLAGS,
};

/**
 * The demo reference, decoded as a docs generator decodes a kit's.
 */
export const demoReference = Effect.suspend(() => {
  return decodeCommandLineReference(DEMO_REFERENCE);
});
