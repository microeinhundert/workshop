import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Config, Effect, Function, String } from 'effect';
import { Argument, CliConfig, Command, Flag, GlobalFlag } from 'effect/cli';

import { commandReferences, type FlagReference } from '#src/app/cli/command-reference.ts';

/**
 * A command tree as a kit writes one: a root with a described subcommand that takes a flag and an argument, and a
 * group with a subcommand of its own.
 */
const DEMO_COMMAND = Command.make('demo-kit').pipe(
  Command.withDescription('Run the demo kit'),
  Command.withSubcommands([
    Command.make(
      'approve',
      {
        check: Flag.String('check').pipe(Flag.atLeast(0)),
        config: Flag.String('config').pipe(Flag.withDescription('The configuration to read')),
        only: Flag.String('only').pipe(Flag.atLeast(1)),
        version: Argument.String('version').pipe(Argument.withDescription('The version to approve')),
      },
      Function.constant(Effect.void),
    ).pipe(Command.withDescription('Approve a version')),
    Command.make('job').pipe(Command.withSubcommands([Command.make('plan', {}, Function.constant(Effect.void))])),
  ]),
);

/**
 * `--colour`, a flag of every command below the one that declares it, whose negated form has a name of its own.
 */
const ColourFlag = GlobalFlag.Setting('colour')({
  flag: Flag.Boolean('colour').pipe(Flag.withNegation('plain'), Flag.withDefault(true)),
});

/**
 * A command with a boolean flag of every kind of negation: `--quiet` with the default one, `--validate` with a renamed
 * one and `--colour`, which has none, beside the global flag of the same name, which has.
 */
const NEGATED_COMMAND = Command.make('demo-kit').pipe(
  Command.withSubcommands([
    Command.make(
      'format',
      {
        colour: Flag.Boolean('colour').pipe(Flag.withoutNegation),
        quiet: Flag.Boolean('quiet'),
        validate: Flag.Boolean('validate').pipe(Flag.withNegation('skip-validate')),
        width: Flag.Int('width'),
      },
      Function.constant(Effect.void),
    ),
  ]),
  Command.withGlobalFlags([ColourFlag]),
);

/**
 * A command with a flag of every kind of default: on, off, none, on where the environment does not say, one that only a
 * run knows before one that is on, and one of a flag that is not boolean though its value is.
 */
const DEFAULTED_COMMAND = Command.make(
  'demo-kit',
  {
    cache: Flag.Boolean('cache').pipe(Flag.withFallbackConfig(Config.Boolean('DEMO_CACHE')), Flag.withDefault(true)),
    colour: Flag.Boolean('colour').pipe(Flag.withDefault(true)),
    level: Flag.String('level').pipe(Flag.map(String.isNonEmpty), Flag.withDefault(true)),
    pager: Flag.Boolean('pager').pipe(Flag.withDefault(Effect.succeed(true)), Flag.withDefault(true)),
    quiet: Flag.Boolean('quiet').pipe(Flag.withDefault(false)),
    strict: Flag.Boolean('strict'),
  },
  Function.constant(Effect.void),
);

/**
 * A command that shares `--strict` with every command below it, and a group that shares `--out` with its own alone.
 */
const SHARING_COMMAND = Command.make('demo-kit').pipe(
  Command.withSharedFlags({
    strict: Flag.Boolean('strict').pipe(Flag.withAlias('s'), Flag.withNegation('lenient'), Flag.withDefault(true), Flag.withDescription('Fail on a warning')),
  }),
  Command.withSubcommands([
    Command.make(
      'plan',
      {
        quiet: Flag.Boolean('quiet'),
      },
      Function.constant(Effect.void),
    ),
    Command.make('job').pipe(
      Command.withSharedFlags({
        out: Flag.String('out').pipe(Flag.atLeast(0)),
      }),
      Command.withSubcommands([Command.make('build', {}, Function.constant(Effect.void))]),
    ),
  ]),
);

/**
 * A command line whose built-in flags are `--help` and one of its own, `--guide`.
 */
const GUIDED_CONFIG = CliConfig.make({
  builtIns: [
    GlobalFlag.Help,
    GlobalFlag.Action({
      flag: Flag.Boolean('guide').pipe(Flag.withNegation('unguided'), Flag.withDefault(false)),
      run: Function.constant(Effect.void),
    }),
  ],
});

/**
 * The name of each flag with its negated form.
 */
const negations = (flags: readonly FlagReference[]) => {
  return Array.map(flags, (flag) => {
    return [flag.name, flag.negation];
  });
};

layer(NodeServices.layer)('commandReferences', (it) => {
  it.effect('lists every command of the tree from its help, each before its subcommands, with its flags and arguments', () => {
    return Effect.gen(function* () {
      const references = yield* commandReferences(DEMO_COMMAND);

      assert.deepStrictEqual(
        Array.map(references, (reference) => {
          return Array.join(reference.path, ' ');
        }),
        ['demo-kit', 'demo-kit approve', 'demo-kit job', 'demo-kit job plan'],
      );

      const [root, approve] = references;

      assert.strictEqual(root?.description, 'Run the demo kit');
      assert.deepStrictEqual(root?.subcommands, ['approve', 'job']);
      assert.strictEqual(approve?.description, 'Approve a version');
      assert.deepStrictEqual(
        Array.map(approve?.flags ?? [], (flag) => {
          return [flag.name, flag.description, flag.required];
        }),
        [
          ['check', '', false],
          ['config', 'The configuration to read', true],
          ['only', '', true],
        ],
      );
      assert.deepStrictEqual(
        Array.map(approve?.arguments ?? [], (argument) => {
          return [argument.name, argument.description, argument.variadic];
        }),
        [['version', 'The version to approve', false]],
      );
      assert.isTrue(
        Array.some(root?.globalFlags ?? [], (flag) => {
          return flag.name === 'help';
        }),
      );
    });
  });

  it.effect("gives each flag's negated form as the command line reads it, renamed or not, and none where it has none", () => {
    return Effect.gen(function* () {
      const references = yield* commandReferences(NEGATED_COMMAND);
      const format = yield* Effect.fromOption(Array.last(references));

      assert.deepStrictEqual(negations(format.flags), [
        ['colour', null],
        ['quiet', '--no-quiet'],
        ['validate', '--skip-validate'],
        ['width', null],
      ]);
      assert.deepStrictEqual(negations(format.globalFlags), [
        ['help', '--no-help'],
        ['version', '--no-version'],
        ['wizard', '--no-wizard'],
        ['completions', null],
        ['log-level', null],
        ['colour', '--plain'],
      ]);
    });
  });

  it.effect('says which boolean flags are on when a command line leaves them out, no built-in one among them', () => {
    return Effect.gen(function* () {
      const [root] = yield* commandReferences(DEFAULTED_COMMAND);

      const onByDefault = Array.filter([...(root?.flags ?? []), ...(root?.globalFlags ?? [])], (flag) => {
        return flag.isOnByDefault;
      });

      assert.deepStrictEqual(
        Array.map(onByDefault, (flag) => {
          return flag.name;
        }),
        ['colour'],
      );
    });
  });

  it.effect('lists the flags a command inherits from the commands above it after its own, on the commands they reach alone', () => {
    return Effect.gen(function* () {
      const references = yield* commandReferences(SHARING_COMMAND);

      const strict = {
        aliases: ['-s'],
        description: 'Fail on a warning',
        isOnByDefault: true,
        name: 'strict',
        negation: '--lenient',
        required: false,
        type: 'boolean',
      };

      const quiet = {
        aliases: [],
        description: '',
        isOnByDefault: false,
        name: 'quiet',
        negation: '--no-quiet',
        required: false,
        type: 'boolean',
      };

      const out = {
        aliases: [],
        description: '',
        isOnByDefault: false,
        name: 'out',
        negation: null,
        required: false,
        type: 'string',
      };

      assert.deepStrictEqual(
        Array.map(references, (reference) => {
          return [Array.join(reference.path, ' '), reference.flags];
        }),
        [
          ['demo-kit', [strict]],
          ['demo-kit plan', [quiet, strict]],
          ['demo-kit job', [out, strict]],
          ['demo-kit job build', [strict, out]],
        ],
      );
    });
  });

  it.effect('reads the built-in flags a command line is configured with, as its help lists them', () => {
    return Effect.gen(function* () {
      const [root] = yield* commandReferences(NEGATED_COMMAND);

      assert.deepStrictEqual(negations(root?.globalFlags ?? []), [
        ['help', '--no-help'],
        ['guide', '--unguided'],
        ['colour', '--plain'],
      ]);
    }).pipe(Effect.provideService(CliConfig.CliConfig, GUIDED_CONFIG));
  });
});
