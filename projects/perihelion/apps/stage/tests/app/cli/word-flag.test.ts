import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { commandRuns, printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Ref } from 'effect';
import { Command } from 'effect/cli';

import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * A command with a flag of two words that keeps the word it was given.
 */
const lightCommand = Effect.gen(function* () {
  const taken = yield* Ref.make(Option.none<string>());

  const run = commandRuns(
    Command.make(
      'light',
      {
        shutter: wordFlag('shutter', ['steady', 'strobe']),
      },
      ({ shutter }) => {
        return Ref.set(taken, Option.some(shutter));
      },
    ),
  );

  return {
    run,
    taken: Ref.get(taken),
  };
});

/**
 * What a run printed to the standard output, as one text.
 */
const textOf = (logLines: readonly unknown[]) => {
  return Array.join(Array.map(logLines, globalThis.String), '\n');
};

layer(NodeServices.layer)('A flag that takes one of a few words', (it) => {
  it.effect('gives the word, and lists the words it takes in the help', () => {
    return Effect.gen(function* () {
      const { run, taken } = yield* lightCommand;

      yield* run(['--shutter', 'strobe']);

      const { logLines } = yield* printedBy(run(['--help']));
      const word = yield* taken;

      assertSome(word, 'strobe');
      assert.include(textOf(logLines), '(choices: steady, strobe)');
    });
  });

  it.effect.each([
    {
      offers: "'steady' 'strobe'",
      shell: 'bash',
    },
    {
      offers: ':(steady strobe)',
      shell: 'zsh',
    },
    {
      offers: "'steady strobe'",
      shell: 'fish',
    },
  ])('offers the words it takes in the completions of $shell', ({ offers, shell }) => {
    return Effect.gen(function* () {
      const { run } = yield* lightCommand;
      const { logLines } = yield* printedBy(run(['--completions', shell]));

      assert.include(textOf(logLines), offers);
    });
  });
});
