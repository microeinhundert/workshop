import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { commandReferences } from '#src/app/cli/command-reference.ts';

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
});
