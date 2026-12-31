import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandRuns, printedBy, printedText } from '@microeinhundert/test-kit';
import { Effect, pipe, Schema, String } from 'effect';
import { Command } from 'effect/cli';

import { fileFlag, fileNameFlag, pathArgument } from '#src/app/cli/schema-flag.ts';

layer(NodeServices.layer)('A flag or an argument that takes a file', (it) => {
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
      const offered = yield* Effect.forEach(
        [
          {
            svg: fileFlag('svg', Schema.String),
          },
          {
            output: fileNameFlag('output', Schema.String),
          },
          {
            names: pathArgument('file'),
          },
        ],
        (config) => {
          return Effect.gen(function* () {
            const { logLines } = yield* printedBy(commandRuns(Command.make('draw', config))(['--completions', shell]));

            return pipe(printedText(logLines), String.includes(offers));
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(offered, [true, true, true]);
    });
  });
});
