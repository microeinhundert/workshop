import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandRuns, printedBy, printedText } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { fileFlag } from '#src/app/cli/schema-flag.ts';

layer(NodeServices.layer)('A flag that takes a file', (it) => {
  it.effect.each([
    {
      offers: '-f "$cur"',
      shell: 'bash',
    },
    {
      offers: ':file:_files',
      shell: 'zsh',
    },
    {
      offers: '-r -F',
      shell: 'fish',
    },
  ])('offers the names of files in the completions of $shell', ({ offers, shell }) => {
    return Effect.gen(function* () {
      const run = commandRuns(
        Command.make('draw', {
          svg: fileFlag('svg', Schema.String),
        }),
      );

      const { logLines } = yield* printedBy(run(['--completions', shell]));

      assert.include(printedText(logLines), offers);
    });
  });
});
