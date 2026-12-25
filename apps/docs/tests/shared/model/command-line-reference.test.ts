import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, pipe, Struct } from 'effect';

import { codeTexts, commandLinePage, commandLineProblems, type CommandLineReference, decodeCommandLineReference } from '#src/shared/model/command-line-reference.ts';

/**
 * `--profile`, which `demo-kit` shares with every command below it, so the reference lists it with each.
 */
const PROFILE_FLAG = {
  aliases: ['-p'],
  description: 'The profile to run with',
  name: 'profile',
  negation: null,
  required: false,
  type: 'string',
};

/**
 * A kit's command line as its reference holds it: `demo-kit` with `plan --config <path> --quiet` and a `job` group
 * that keeps `--list` to itself and whose `build` takes `--out`, the shared `--profile` and the global `--help`.
 */
const DEMO_REFERENCE = {
  commands: [
    {
      arguments: [],
      description: 'Run the demo kit',
      flags: [PROFILE_FLAG],
      path: ['demo-kit'],
      subcommands: ['plan', 'job'],
      usage: 'demo-kit <subcommand> [flags]',
    },
    {
      arguments: [],
      description: 'Plan the releases',
      flags: [
        {
          aliases: [],
          description: 'The configuration to read',
          name: 'config',
          negation: null,
          required: true,
          type: 'string',
        },
        {
          aliases: ['-q'],
          description: 'Print nothing but problems',
          name: 'quiet',
          negation: '--no-quiet',
          required: false,
          type: 'boolean',
        },
        {
          aliases: [],
          description: 'Check the configuration first',
          name: 'validate',
          negation: '--skip-validate',
          required: false,
          type: 'boolean',
        },
        {
          aliases: [],
          description: 'Plan again after a refusal',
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
  ],
  globalFlags: [
    {
      aliases: ['-h'],
      description: 'Show the help',
      name: 'help',
      negation: '--no-help',
      required: false,
      type: 'boolean',
    },
  ],
};

/**
 * The demo reference, decoded as a docs generator decodes a kit's.
 */
const demoReference = Effect.suspend(() => {
  return decodeCommandLineReference(DEMO_REFERENCE);
});

/**
 * The problems of every code text of a page against the demo reference.
 */
const pageProblems = (reference: CommandLineReference, page: string) => {
  return Array.flatMap(codeTexts(page), (code) => {
    return commandLineProblems('demo-kit', reference, code);
  });
};

describe('command-line-reference', () => {
  describe('commandLineProblems', () => {
    it.effect('finds nothing wrong in command lines that name only commands and flags the kit has', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            'Run `demo-kit plan --config release.config.ts` or `npx demo-kit job build --out dist 1.0.0 --help`.',
            '`demo-kit is not installed.` is a message, not a command; `other-kit plan --nope` is another tool.',
            '```console\n$ npx demo-kit plan --config=release.config.ts\nplanned\n```',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), []);
      });
    });

    it.effect('names each command and flag a command line gives that the kit does not have, behind npx and a prompt too', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['Run `demo-kit publish` and `demo-kit plan --strict`.', '```sh\nnpx demo-kit job deploy\n```', '```console\n$ demo-kit job build --in dist\n```'], '\n\n');

        assert.sameMembers([...pageProblems(reference, page)], ['demo-kit has no command publish', 'demo-kit plan has no flag --strict', 'demo-kit job has no command deploy', 'demo-kit job build has no flag --in']);
      });
    });

    it.effect('takes the negated form the reference gives a flag of the command or of every command, and no form it does not give', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            '`demo-kit plan --no-quiet --no-help`',
            '`demo-kit plan --skip-validate`',
            '`demo-kit plan --no-validate`',
            '`demo-kit plan --no-force`',
            '`demo-kit plan --no-config`',
            '`demo-kit plan --no-q`',
            '`demo-kit plan --no-loud`',
            '`demo-kit job build --no-quiet --out dist`',
            '`demo-kit job build --no-out`',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), [
          'demo-kit plan has no flag --no-validate',
          'demo-kit plan has no flag --no-force',
          'demo-kit plan has no flag --no-config',
          'demo-kit plan has no flag --no-q',
          'demo-kit plan has no flag --no-loud',
          'demo-kit job build has no flag --no-quiet',
          'demo-kit job build has no flag --no-out',
        ]);
      });
    });

    it.effect('takes a shared and a global flag before and after the subcommand', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['`demo-kit plan --quiet --profile ci`', '`demo-kit --profile ci plan --quiet`', '`demo-kit --help job --profile=ci build --out dist 1.0.0`'], '\n\n');

        assert.deepStrictEqual(pageProblems(reference, page), []);
      });
    });

    it.effect("refuses before a subcommand the subcommand's own flags and those the command above it keeps to itself", () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['`demo-kit --quiet plan --loud`', '`demo-kit job --list`', '`demo-kit --profile ci job --list build`'], '\n\n');

        assert.deepStrictEqual(pageProblems(reference, page), ['demo-kit takes no flag --quiet before a subcommand', 'demo-kit plan has no flag --loud', 'demo-kit job takes no flag --list before a subcommand']);
      });
    });

    it.effect('reads the code of fenced blocks line by line and the inline code spans outside them', () => {
      return Effect.sync(() => {
        assert.deepStrictEqual(codeTexts('a `b` c\n\n```sh\nd `e`\nf\n```\n\n`g`'), ['d `e`', 'f', 'b', 'g']);
      });
    });
  });

  describe('decodeCommandLineReference', () => {
    it.effect('refuses a reference whose flags do not say whether they have a negated form, naming the flag', () => {
      return Effect.gen(function* () {
        const failure = yield* pipe(
          decodeCommandLineReference({
            commands: [],
            globalFlags: Array.map(DEMO_REFERENCE.globalFlags, Struct.omit(['negation'])),
          }),
          Effect.flip,
        );

        assert.include(failure.message, '["globalFlags"][0]["negation"]');
      });
    });
  });

  describe('commandLinePage', () => {
    it.effect('writes a section per command with its usage, arguments, flags and subcommands, and the global flags first', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = yield* commandLinePage({
          description: 'Every command of demo-kit.',
          file: 'reference/cli.mdx',
          reference,
          title: 'Command line',
        });

        assert.strictEqual(page.file, 'reference/cli.mdx');
        assert.include(page.text, 'title: "Command line"');
        assert.include(page.text, '## Global flags');
        assert.include(page.text, '| `--help`, `-h` | `boolean` | no | Show the help |');
        assert.include(page.text, '## `demo-kit job build`');
        assert.include(page.text, '```text\ndemo-kit job build --out directory <version>\n```');
        assert.include(page.text, '| `version` | `string` | yes | The version to build |');
        assert.include(page.text, '| `--out`, `-o` | `directory` | yes | The folder to write into |');
        assert.include(page.text, 'Subcommands:\n\n- `demo-kit job build`');
        assert.match(page.text, /## Global flags[\s\S]*## `demo-kit`\n/u);
      });
    });
  });
});
