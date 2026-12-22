import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Ref } from 'effect';
import { Command } from 'effect/cli';

import { wordFlag } from '#src/app/cli/word-flag.ts';
import { runsOf } from '#tests/helpers/command-runs.ts';

layer(NodeServices.layer)('A flag that takes one of a few words', (it) => {
  it.effect('gives the word, and lists the words it takes in the help, where the shell completions read them too', () => {
    return Effect.gen(function* () {
      const taken = yield* Ref.make(Option.none<string>());

      const run = runsOf(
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

      yield* run(['--shutter', 'strobe']);

      const { logLines } = yield* printedBy(run(['--help']));
      const word = yield* Ref.get(taken);

      assertSome(word, 'strobe');
      assert.include(Array.join(Array.map(logLines, globalThis.String), '\n'), '(choices: steady, strobe)');
    });
  });
});
