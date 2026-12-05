import { assert, describe, it } from '@effect/vitest';
import { Array, Option, String } from 'effect';

import { launchedAs, launchedCommand } from '#src/shared/model/package-launchers.ts';

describe('launchedCommand', () => {
  it.each([
    {
      expected: Option.some('prettier --write a.ts'),
      line: 'npx -y prettier --write a.ts',
    },
    {
      expected: Option.some('prettier --write a.ts'),
      line: 'npm exec -- prettier --write a.ts',
    },
    {
      expected: Option.some('prettier a.ts'),
      line: 'pnpm exec prettier a.ts',
    },
    {
      expected: Option.some('create-vite app'),
      line: 'pnpm dlx -p create-vite create-vite app',
    },
    {
      expected: Option.some('prettier'),
      line: 'bunx --bun prettier',
    },
    {
      expected: Option.some('prettier'),
      line: 'bun x prettier',
    },
    {
      expected: Option.none(),
      line: 'pnpm install',
    },
    {
      expected: Option.none(),
      line: 'npx --yes',
    },
    {
      expected: Option.none(),
      line: 'bun run x',
    },
  ])('reads $line', ({ expected, line }) => {
    assert.deepStrictEqual(Option.map(launchedCommand(String.split(line, ' ')), Array.join(' ')), expected);
  });

  describe('launchedAs', () => {
    it.each([
      {
        folder: Option.some('sub'),
        guesses: [],
        line: 'uv run --directory sub python3 x.py',
      },
      {
        folder: Option.some('sub'),
        guesses: [],
        line: 'uv run --directory=sub python3 x.py',
      },
      {
        folder: Option.none(),
        guesses: [],
        line: 'uv run --project=sub python3 x.py',
      },
      {
        folder: Option.none(),
        guesses: ['python3 -c x', 'x'],
        line: 'uv run --cache-dir d python3 -c x',
      },
      {
        folder: Option.none(),
        guesses: [],
        line: 'npx -y tsx x.ts',
      },
    ])('reads the folder and the guesses of $line', ({ folder, guesses, line }) => {
      const read = Option.getOrThrow(launchedAs(String.split(line, ' ')));

      assert.deepStrictEqual(read.folder, folder);
      assert.deepStrictEqual(Array.map(read.guesses, Array.join(' ')), guesses);
    });
  });
});
